import { createServer } from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase, createDatabaseRouter, withDatabase } from './db.mjs';
import { decryptSecret, encryptSecret, getCredentialKey } from './tenant-secrets.mjs';
import { localDateParts, localDateTimeToUtc, normalizeWhatsAppRecipient, sendWhatsAppTemplate } from './whatsapp.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const sessionDuration = 7 * 24 * 60 * 60 * 1000;
const bodyLimit = 5 * 1024 * 1024;
const cookieName = 'maison_session';
const platformBaseDomain = String(process.env.PLATFORM_BASE_DOMAIN||'').trim().toLowerCase().replace(/^\.+|\.+$/g,'');
const localSharedDatabase = process.env.MAISON_LOCAL_SHARED_DB === '1';
if (localSharedDatabase && process.env.NODE_ENV === 'production') throw new Error('MAISON_LOCAL_SHARED_DB cannot be used in production.');
if (localSharedDatabase && !['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error('MAISON_LOCAL_SHARED_DB requires a loopback HOST.');
const moduleCatalog = [
  {key:'crm',label:'Customer CRM'},
  {key:'appointments',label:'Appointments'},
  {key:'billing',label:'Billing'},
  {key:'services',label:'Services & pricing'},
  {key:'inventory',label:'Inventory & suppliers'},
  {key:'finance',label:'Expenses & cash'},
  {key:'team',label:'Team & payroll'},
  {key:'engagement',label:'Memberships & offers'},
  {key:'reports',label:'Reports'}
];
const allModuleKeys = moduleCatalog.map((module)=>module.key);
const defaultModulesJson = JSON.stringify(allModuleKeys);
const moduleCollections = {
  crm:['customers','reminders','memberships','offers','complaints','feedback','followups','savedSegments','reminderHistory','packageMasters','packageRedemptions','serviceHistory'],
  appointments:['appointments'],
  billing:['bills','paymentHistory','refunds'],
  services:['services','priceHistory'],
  inventory:['products','suppliers','purchases','stockMovements','supplierPayments'],
  finance:['expenses','closings','cashEntries'],
  team:['staff','attendance','leaves','salaries','salaryAdvances','roles'],
  engagement:['memberships','offers','packageMasters','packageRedemptions','offerContacts'],
  reports:[]
};
const collectionModules=Object.fromEntries(Object.entries(moduleCollections).flatMap(([module,collections])=>collections.map((collection)=>[collection,module])));

const platformDatabaseConfig = {
  host: process.env.MAISON_DB_HOST || process.env.db_host || '127.0.0.1',
  port: Number(process.env.MAISON_DB_PORT || process.env.db_port || 3306),
  user: process.env.MAISON_DB_USER || process.env.db_user,
  password: process.env.MAISON_DB_PASSWORD ?? process.env.db_password,
  database: process.env.MAISON_DB_NAME || process.env.db_name,
  ssl: process.env.MAISON_DB_SSL === '1' ? {} : undefined
};
if (!platformDatabaseConfig.user || !platformDatabaseConfig.database) throw new Error('Set MAISON_DB_USER, MAISON_DB_PASSWORD and MAISON_DB_NAME to connect to MySQL/MariaDB.');
const platformDatabase = createDatabase(platformDatabaseConfig);
const database = createDatabaseRouter(platformDatabase);
const credentialKey = localSharedDatabase ? null : getCredentialKey(process.env.MAISON_CREDENTIALS_KEY);
const whatsappCredentialKey = credentialKey || (process.env.MAISON_CREDENTIALS_KEY ? getCredentialKey(process.env.MAISON_CREDENTIALS_KEY) : null);
const whatsappGraphApiVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v23.0';
if (!/^v\d+\.\d+$/.test(whatsappGraphApiVersion)) throw new Error('WHATSAPP_GRAPH_API_VERSION must look like v23.0.');
const tenantDatabases = new Map();
const tableOptions = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const platformSchema = [
  `CREATE TABLE IF NOT EXISTS studios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    pricing_mode VARCHAR(32) NOT NULL DEFAULT 'same',
    slug VARCHAR(64) NOT NULL DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    logo_data LONGTEXT NOT NULL,
    modules_json VARCHAR(1000) NOT NULL DEFAULT '${defaultModulesJson}',
    is_platform TINYINT NOT NULL DEFAULT 0,
    tenant_db_name VARCHAR(64) NULL,
    tenant_db_user VARCHAR(32) NULL,
    tenant_db_password_enc TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY studios_slug_idx (slug),
    UNIQUE KEY studios_tenant_db_idx (tenant_db_name)
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    studio_id INT NOT NULL,
    email VARCHAR(255) NULL,
    phone VARCHAR(40) NULL,
    password_salt VARCHAR(64) NOT NULL,
    password_hash VARCHAR(256) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'Owner',
    staff_name VARCHAR(255) NOT NULL DEFAULT '',
    allowed_branch_ids VARCHAR(4000) NOT NULL DEFAULT '[]',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY users_email_idx (email),
    UNIQUE KEY users_studio_phone_idx (studio_id, phone),
    CONSTRAINT users_studio_fk FOREIGN KEY (studio_id) REFERENCES studios(id)
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ${tableOptions}`
];
const tenantSchema = [
  `CREATE TABLE IF NOT EXISTS tenant_studios (
    id INT PRIMARY KEY
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS records (
    studio_id INT NOT NULL,
    collection VARCHAR(64) NOT NULL,
    record_id VARCHAR(191) NOT NULL,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, collection, record_id),
    CONSTRAINT records_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS studio_settings (
    studio_id INT PRIMARY KEY,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT studio_settings_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS studio_backups (
    studio_id INT NOT NULL,
    backup_date VARCHAR(10) NOT NULL,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, backup_date),
    CONSTRAINT studio_backups_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS studio_branches (
    id VARCHAR(64) NOT NULL,
    studio_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    address VARCHAR(250) NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    manager VARCHAR(100) NOT NULL DEFAULT '',
    opening_hours VARCHAR(200) NOT NULL DEFAULT '',
    gst_number VARCHAR(40) NOT NULL DEFAULT '',
    active TINYINT NOT NULL DEFAULT 1,
    is_primary TINYINT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, id),
    UNIQUE KEY studio_branches_name_idx (studio_id, name),
    CONSTRAINT studio_branches_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS branch_records (
    studio_id INT NOT NULL,
    branch_id VARCHAR(64) NOT NULL,
    collection VARCHAR(64) NOT NULL,
    record_id VARCHAR(191) NOT NULL,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, branch_id, collection, record_id),
    CONSTRAINT branch_records_branch_fk FOREIGN KEY (studio_id, branch_id) REFERENCES studio_branches(studio_id, id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS central_customers (
    studio_id INT NOT NULL,
    record_id VARCHAR(191) NOT NULL,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, record_id),
    CONSTRAINT central_customers_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS branch_backups (
    studio_id INT NOT NULL,
    branch_id VARCHAR(64) NOT NULL,
    backup_date VARCHAR(10) NOT NULL,
    payload LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, branch_id, backup_date),
    CONSTRAINT branch_backups_branch_fk FOREIGN KEY (studio_id, branch_id) REFERENCES studio_branches(studio_id, id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS whatsapp_config (
    studio_id INT PRIMARY KEY,
    phone_number_id VARCHAR(32) NOT NULL,
    access_token_enc TEXT NOT NULL,
    automation_json LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT whatsapp_config_studio_fk FOREIGN KEY (studio_id) REFERENCES tenant_studios(id) ON DELETE CASCADE
  ) ${tableOptions}`,
  `CREATE TABLE IF NOT EXISTS whatsapp_deliveries (
    studio_id INT NOT NULL,
    branch_id VARCHAR(64) NOT NULL,
    event_key VARCHAR(191) NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    record_id VARCHAR(191) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    attempts INT NOT NULL DEFAULT 0,
    meta_message_id VARCHAR(191) NOT NULL DEFAULT '',
    last_error VARCHAR(500) NOT NULL DEFAULT '',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (studio_id, branch_id, event_key),
    KEY whatsapp_deliveries_pending_idx (studio_id, branch_id, status, event_type),
    CONSTRAINT whatsapp_deliveries_branch_fk FOREIGN KEY (studio_id, branch_id) REFERENCES studio_branches(studio_id, id) ON DELETE CASCADE
  ) ${tableOptions}`
];
for (const statement of platformSchema) await platformDatabase.exec(statement);
const userEmailColumn=await platformDatabase.prepare("SHOW COLUMNS FROM users LIKE 'email'").get();
if(userEmailColumn?.Null==='NO')await platformDatabase.exec('ALTER TABLE users MODIFY email VARCHAR(255) NULL');
const userColumns=await platformDatabase.prepare("SHOW COLUMNS FROM users LIKE 'phone'").all();
if(!userColumns.length)await platformDatabase.exec('ALTER TABLE users ADD COLUMN phone VARCHAR(40) NULL');
const userPhoneIndex=await platformDatabase.prepare("SHOW INDEX FROM users WHERE Key_name='users_studio_phone_idx'").all();
if(!userPhoneIndex.length)await platformDatabase.exec('ALTER TABLE users ADD UNIQUE KEY users_studio_phone_idx (studio_id, phone)');
await platformDatabase.prepare("UPDATE studios SET name='Beau-Sense Platform' WHERE is_platform=1 AND name='Maison Platform'").run();

async function initializeTenantSchema(tenantDatabase, studioId) {
  for (const statement of tenantSchema) await tenantDatabase.exec(statement);
  if (studioId) {
    await tenantDatabase.prepare('INSERT IGNORE INTO tenant_studios(id) VALUES(?)').run(studioId);
  }
}

if (localSharedDatabase) await initializeTenantSchema(platformDatabase);

async function tenantDatabaseForStudio(studioId) {
  if (!tenantDatabases.has(studioId)) {
    const pending = (async () => {
      const tenant = await platformDatabase.prepare('SELECT tenant_db_name,tenant_db_user,tenant_db_password_enc FROM studios WHERE id=? AND is_platform=0').get(studioId);
      if (localSharedDatabase && tenant && !tenant.tenant_db_name && !tenant.tenant_db_user && !tenant.tenant_db_password_enc) {
        await initializeTenantSchema(platformDatabase, studioId);
        return platformDatabase;
      }
      if (!tenant?.tenant_db_name || !tenant.tenant_db_user || !tenant.tenant_db_password_enc) {
        throw new Error(`Parlour ${studioId} is missing its database configuration.`);
      }
      const tenantDatabase = createDatabase({
        host: platformDatabaseConfig.host,
        port: platformDatabaseConfig.port,
        ssl: platformDatabaseConfig.ssl,
        user: tenant.tenant_db_user,
        password: decryptSecret(tenant.tenant_db_password_enc,credentialKey || getCredentialKey(process.env.MAISON_CREDENTIALS_KEY)),
        database: tenant.tenant_db_name
      });
      try {
        await initializeTenantSchema(tenantDatabase,studioId);
        return tenantDatabase;
      } catch (error) {
        await tenantDatabase.close();
        throw error;
      }
    })();
    tenantDatabases.set(studioId,pending);
  }
  try {
    return await tenantDatabases.get(studioId);
  } catch (error) {
    tenantDatabases.delete(studioId);
    throw error;
  }
}

async function withTenantDatabase(studioId, work) {
  const tenantDatabase=await tenantDatabaseForStudio(studioId);
  return withDatabase(tenantDatabase,work);
}

async function verifyTenantDatabase(config) {
  const tenantDatabase=createDatabase(config);
  try {
    await initializeTenantSchema(tenantDatabase);
  } finally {
    await tenantDatabase.close();
  }
}

function slugify(value) {
  return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
}
if(process.env.NODE_ENV==='production'&&!platformBaseDomain)throw new Error('PLATFORM_BASE_DOMAIN must be configured for production subdomain routing.');

const backupRetention = "backup_date < DATE_FORMAT(DATE_SUB(?, INTERVAL 30 DAY), '%Y-%m-%d')";
const statements = {
  superAdminCount: platformDatabase.prepare("SELECT COUNT(*) AS count FROM users WHERE role='SuperAdmin'"),
  userByEmail: platformDatabase.prepare('SELECT id, studio_id, email, password_salt, password_hash, role, staff_name, allowed_branch_ids FROM users WHERE email = ?'),
  userByPhoneInStudio: platformDatabase.prepare('SELECT id, studio_id, email, password_salt, password_hash, role, staff_name, allowed_branch_ids FROM users WHERE phone = ? AND studio_id = ?'),
  usersByStudio: platformDatabase.prepare('SELECT id, email, phone, role, staff_name, allowed_branch_ids, created_at FROM users WHERE studio_id = ? ORDER BY created_at, id'),
  insertAccount: platformDatabase.prepare('INSERT INTO users(studio_id, email, phone, password_salt, password_hash, role, staff_name, allowed_branch_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
  updateAccountAccess: platformDatabase.prepare('UPDATE users SET role = ?, allowed_branch_ids = ? WHERE id = ? AND studio_id = ?'),
  deleteAccount: platformDatabase.prepare('DELETE FROM users WHERE id = ? AND studio_id = ?'),
  insertStudio: platformDatabase.prepare('INSERT INTO studios(name,slug,status,logo_data,modules_json,tenant_db_name,tenant_db_user,tenant_db_password_enc,is_platform) VALUES (?,?,?,?,?,?,?,?,0)'),
  insertPlatformStudio: platformDatabase.prepare("INSERT INTO studios(name,slug,status,logo_data,modules_json,is_platform) VALUES ('Beau-Sense Platform','__platform__','active','', '[]',1)"),
  insertUser: platformDatabase.prepare('INSERT INTO users(studio_id, email, password_salt, password_hash) VALUES (?, ?, ?, ?)'),
  insertPlatformAdmin: platformDatabase.prepare("INSERT INTO users(studio_id,email,password_salt,password_hash,role,allowed_branch_ids) VALUES (?,?,?,?, 'SuperAdmin','[]')"),
  insertSession: platformDatabase.prepare('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
  sessionUser: platformDatabase.prepare(`
    SELECT users.id, users.studio_id, users.email, users.role, users.staff_name, users.allowed_branch_ids, studios.pricing_mode, studios.name AS studio_name, studios.slug AS studio_slug, studios.status AS studio_status, studios.is_platform, studios.modules_json
    FROM sessions JOIN users ON sessions.user_id = users.id
    JOIN studios ON users.studio_id = studios.id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `),
  deleteSession: platformDatabase.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  selectRecords: database.prepare('SELECT collection, record_id, payload FROM records WHERE studio_id = ?'),
  getSettings: database.prepare('SELECT payload FROM studio_settings WHERE studio_id = ?')
};

function json(response, status, value, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let data = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      data += chunk;
      if (Buffer.byteLength(data) > bodyLimit) {
        reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
        request.destroy();
      }
    });
    request.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch { reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 })); }
    });
    request.on('error', reject);
  });
}

function cookieValue(request, name) {
  const cookies = request.headers.cookie || '';
  for (const pair of cookies.split(';')) {
    const separator = pair.indexOf('=');
    if (separator > 0 && pair.slice(0, separator).trim() === name) return decodeURIComponent(pair.slice(separator + 1).trim());
  }
  return '';
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function passwordHash(password, salt) {
  return scryptSync(password, salt, 64).toString('hex');
}

async function modulesForStudio(studioId) {
  const row=await platformDatabase.prepare('SELECT modules_json FROM studios WHERE id=? AND is_platform=0').get(studioId);
  if(!row)return [];
  try{
    const parsed=JSON.parse(row.modules_json||defaultModulesJson);
    if(!Array.isArray(parsed))throw new Error('Configured modules must be an array.');
    return [...new Set(parsed.filter((key)=>allModuleKeys.includes(key)))];
  }catch(error){
    console.error(`Invalid module configuration for studio ${studioId}.`,error);
    throw new Error('This parlour’s module configuration is invalid.');
  }
}

function validateLogoData(value) {
  if(typeof value!=='string')return {error:'Logo must be an image data URL.'};
  if(!value)return '';
  const match=value.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!match)return {error:'Use a PNG, JPEG or WebP logo.'};
  if(Buffer.from(match[2],'base64').length>750_000)return {error:'Logo images must be 750 KB or smaller.'};
  return value;
}

function normalizeModules(value) {
  if(!Array.isArray(value)||value.some((key)=>typeof key!=='string'||!allModuleKeys.includes(key)))return null;
  return [...new Set(value)];
}

async function hostContext(request) {
  let hostname;
  try{hostname=new URL(`http://${request.headers.host||'localhost'}`).hostname.toLowerCase();}
  catch{return {kind:'invalid'};}
  if(platformBaseDomain){
    if(hostname===platformBaseDomain||hostname===`admin.${platformBaseDomain}`)return {kind:'admin',hostname};
    const suffix=`.${platformBaseDomain}`;
    if(hostname.endsWith(suffix)){
      const slug=hostname.slice(0,-suffix.length);
      if(slug&&!slug.includes('.')&&slug!=='admin'){
        const tenant=await platformDatabase.prepare('SELECT id,name,slug,status,logo_data,modules_json FROM studios WHERE slug=? AND is_platform=0').get(slug);
        return {kind:'tenant',hostname,tenant:tenant||null};
      }
    }
    return {kind:'invalid',hostname};
  }
  if(['localhost','127.0.0.1','::1','admin.localhost'].includes(hostname))return {kind:'admin',hostname};
  if(hostname.endsWith('.localhost')){
    const slug=hostname.slice(0,-'.localhost'.length);
    if(slug&&!slug.includes('.')&&slug!=='admin'){
      const tenant=await platformDatabase.prepare('SELECT id,name,slug,status,logo_data,modules_json FROM studios WHERE slug=? AND is_platform=0').get(slug);
      return {kind:'tenant',hostname,tenant:tenant||null};
    }
  }
  return {kind:'invalid',hostname};
}

async function platformStudioId(create=false) {
  let studio=await platformDatabase.prepare('SELECT id FROM studios WHERE is_platform=1').get();
  if(!studio&&create){
    const result=await statements.insertPlatformStudio.run();
    studio={id:result.lastInsertRowid};
  }
  return studio?.id||0;
}

function secretsMatch(candidate,expected) {
  if(typeof candidate!=='string'||typeof expected!=='string')return false;
  const left=createHash('sha256').update(candidate).digest();
  const right=createHash('sha256').update(expected).digest();
  return timingSafeEqual(left,right);
}

async function bootstrapPlatformAdmin() {
  const email=String(process.env.SUPER_ADMIN_EMAIL||'').trim().toLowerCase();
  const password=String(process.env.SUPER_ADMIN_PASSWORD||'');
  if(Boolean(email)!==Boolean(password))throw new Error('Set both SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD to bootstrap the platform administrator.');
  if(!email)return;
  const validation=validateCredentials(email,password);
  if(validation)throw new Error(`Invalid Super Admin bootstrap credentials: ${validation}`);
  if((await statements.superAdminCount.get()).count)return;
  await database.transaction(async () => {
    const studioId=await platformStudioId(true);
    const salt=randomBytes(16).toString('hex');
    await statements.insertPlatformAdmin.run(studioId,email,salt,passwordHash(password,salt));
  });
}

function sessionCookie(token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${cookieName}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

function validateCredentials(email, password) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (typeof password !== 'string' || password.length < 12 || password.length > 200) return 'Password must be between 12 and 200 characters.';
  return '';
}
function validateTeamCredentials(email, phone, password) {
  if(!email&&!phone)return 'Enter an email address or phone number.';
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return 'Enter a valid email address.';
  if(phone&&!/^\d{7,15}$/.test(phone))return 'Enter a valid phone number.';
  if(typeof password!=='string'||password.length<12||password.length>200)return 'Password must be between 12 and 200 characters.';
  return '';
}

async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + sessionDuration;
  await statements.insertSession.run(hashToken(token), userId, expiresAt);
  return { token, expiresAt };
}

async function currentUser(request) {
  const token = cookieValue(request, cookieName);
  if (!token) return null;
  return await statements.sessionUser.get(hashToken(token), Date.now()) || null;
}

async function loadState(studioId) {
  const state = {};
  for (const row of await statements.selectRecords.all(studioId)) {
    if (!state[row.collection]) state[row.collection] = [];
    state[row.collection].push(JSON.parse(row.payload));
  }
  const settings = await statements.getSettings.get(studioId);
  if (settings) state.settings = JSON.parse(settings.payload);
  return state;
}

const branchSelect = database.prepare('SELECT * FROM studio_branches WHERE studio_id = ? AND id = ?');
const branchesSelect = database.prepare('SELECT * FROM studio_branches WHERE studio_id = ? ORDER BY is_primary DESC, LOWER(name)');
const branchRecordsSelect = database.prepare('SELECT collection, record_id, payload FROM branch_records WHERE studio_id = ? AND branch_id = ?');
const centralCustomersSelect = database.prepare('SELECT payload FROM central_customers WHERE studio_id = ? ORDER BY record_id');

function branchRecordId(collection, item, index) {
  return String(collection === 'staff' ? item.id || item.name || item.email || index : item.id ?? item.email ?? item.name ?? index);
}

async function lockStudio(studioId) {
  await database.prepare('SELECT id FROM tenant_studios WHERE id = ? FOR UPDATE').get(studioId);
}

async function ensureStudioBranches(studioId) {
  if ((await branchesSelect.all(studioId)).length) return;
  await database.transaction(async () => {
    await lockStudio(studioId);
    if ((await branchesSelect.all(studioId)).length) return;
    const legacy = await loadState(studioId);
    const settings = legacy.settings || {};
    const id = 'main';
    await database.prepare(`INSERT IGNORE INTO studio_branches(studio_id,id,name,address,phone,manager,opening_hours,gst_number,is_primary)
      VALUES(?,?,?,?,?,?,?,?,1)`).run(studioId,id,String(settings.name||'Main Branch').slice(0,100),String(settings.branch||''),String(settings.phone||''),String(settings.manager||''),String(settings.openingHours||''),String(settings.gstNumber||''));
    const insert = database.prepare('INSERT IGNORE INTO branch_records(studio_id,branch_id,collection,record_id,payload) VALUES(?,?,?,?,?)');
    const addCustomer = database.prepare('INSERT IGNORE INTO central_customers(studio_id,record_id,payload) VALUES(?,?,?)');
    for (const [collection, records] of Object.entries(legacy)) {
      if (collection === 'customers') {
        for (const [index, item] of records.entries()) await addCustomer.run(studioId,String(item.id??item.email??item.name??index),JSON.stringify(item));
      } else if (collection === 'settings') {
        await insert.run(studioId,id,'settings','settings',JSON.stringify(settings));
      } else {
        for (const [index, item] of records.entries()) await insert.run(studioId,id,collection,branchRecordId(collection,item,index),JSON.stringify(item));
      }
    }
    if (!legacy.settings) await insert.run(studioId,id,'settings','settings',JSON.stringify(settings));
    await database.prepare(`INSERT IGNORE INTO branch_backups(studio_id,branch_id,backup_date,payload)
      SELECT studio_id,?,backup_date,payload FROM studio_backups WHERE studio_id=?`).run(id,studioId);
  });
}

function branchAllowed(user, branchId, branches) {
  if (user.role === 'Owner') return true;
  let allowed=[];
  try { allowed=JSON.parse(user.allowed_branch_ids||'[]'); }
  catch (error) { console.error('Invalid allowed branch list for user.',error); }
  if(!allowed.length) allowed=[branches.find((branch)=>branch.is_primary)?.id].filter(Boolean);
  return allowed.includes(branchId);
}

async function resolveBranch(user, searchParams) {
  await ensureStudioBranches(user.studio_id);
  const branches=await branchesSelect.all(user.studio_id);
  const requested=searchParams.get('branchId');
  const branchId=requested||branches.find((branch)=>branchAllowed(user,branch.id,branches))?.id;
  const branch=branchId?await branchSelect.get(user.studio_id,branchId):null;
  if(!branch||!branchAllowed(user,branch.id,branches))throw Object.assign(new Error('You do not have access to this branch.'),{status:403});
  if(!branch.active)throw Object.assign(new Error('This branch is inactive.'),{status:403});
  return branch;
}

function collectionEnabled(modules,collection) {
  const module=collectionModules[collection];
  return !module||modules.includes(module);
}

async function loadBranchState(studioId, branchId) {
  const state={};
  const modules=await modulesForStudio(studioId);
  for(const row of await branchRecordsSelect.all(studioId,branchId)){
    if(row.collection==='settings'){state.settings=JSON.parse(row.payload);continue;}
    if(!collectionEnabled(modules,row.collection))continue;
    (state[row.collection]||=[]).push(JSON.parse(row.payload));
  }
  if(modules.includes('crm'))state.customers=(await centralCustomersSelect.all(studioId)).map((row)=>JSON.parse(row.payload));
  const branch=await branchSelect.get(studioId,branchId);
  state.settings={...state.settings,name:branch.name,branch:branch.address,phone:branch.phone,manager:branch.manager,openingHours:branch.opening_hours,gstNumber:branch.gst_number};
  const mode=(await platformDatabase.prepare('SELECT pricing_mode FROM studios WHERE id = ?').get(studioId))?.pricing_mode||'same';
  if(mode==='same'){
    const primary=(await branchesSelect.all(studioId)).find((item)=>item.is_primary);
    if(primary&&primary.id!==branchId){
      state.services=((await branchRecordsSelect.all(studioId,primary.id)).filter((row)=>row.collection==='services').map((row)=>JSON.parse(row.payload)));
    }
  }
  return state;
}

async function saveBranchState(studioId, branchId, state, actor = null, { enqueueNewBills = false } = {}) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw Object.assign(new Error('State must be a JSON object.'), { status: 400 });
  const previousBills = enqueueNewBills ? await loadBranchState(studioId, branchId).then((current) => current.bills || []) : [];
  const previousBillIds = new Set(previousBills.map((bill) => String(bill.id)));
  const allowedCollections = new Set([
    'customers', 'appointments', 'services', 'products', 'staff', 'bills', 'expenses',
    'reminders', 'memberships', 'offers', 'activity', 'suppliers', 'closings',
    'complaints', 'feedback', 'purchases', 'stockMovements', 'attendance', 'leaves', 'salaries',
    'branches', 'followups', 'cashEntries', 'paymentHistory', 'roles', 'priceHistory', 'reminderHistory',
    'packageMasters', 'packageRedemptions', 'serviceHistory', 'refunds', 'supplierPayments', 'salaryAdvances', 'savedSegments', 'offerContacts'
  ]);
  const modules=await modulesForStudio(studioId);
  for(const [collection,values] of Object.entries(state)){
    if(collectionModules[collection]&&!collectionEnabled(modules,collection)&&Array.isArray(values)&&values.length){
      throw Object.assign(new Error(`The ${collectionModules[collection]} module is not enabled for this parlour.`),{status:403});
    }
  }
  if(actor&&actor.role!=='Owner'){
    const receptionistCollections=new Set(['customers','appointments','bills','reminders','memberships','followups','feedback','complaints','paymentHistory','activity']);
    const permitted=actor.role==='Manager'?new Set([...allowedCollections].filter((collection)=>collection!=='branches')):actor.role==='Receptionist'?receptionistCollections:new Set();
    const current=await loadBranchState(studioId,branchId);
    for(const collection of allowedCollections){
      if(permitted.has(collection))continue;
      if(JSON.stringify(state[collection]??[])!==JSON.stringify(current[collection]??[])){
        throw Object.assign(new Error(`Your ${actor.role.toLowerCase()} role cannot change ${collection}.`),{status:403});
      }
    }
    if(JSON.stringify(state.settings??{})!==JSON.stringify(current.settings??{})){
      throw Object.assign(new Error('Only the owner can change studio settings.'),{status:403});
    }
  }
  const insertCollections = database.prepare('INSERT INTO branch_records(studio_id, branch_id, collection, record_id, payload) VALUES (?, ?, ?, ?, ?)');
  const upsertCustomer=database.prepare(`INSERT INTO central_customers(studio_id,record_id,payload) VALUES(?,?,?)
    ON DUPLICATE KEY UPDATE payload=VALUES(payload),updated_at=CURRENT_TIMESTAMP`);
  await database.transaction(async () => {
    await lockStudio(studioId);
    const replaceCollections=[...allowedCollections].filter((collection)=>collectionEnabled(modules,collection));
    const placeholders=replaceCollections.map(()=>'?').join(',');
    await database.prepare(`DELETE FROM branch_records WHERE studio_id=? AND branch_id=? AND collection IN (${placeholders},'settings')`).run(studioId,branchId,...replaceCollections);
    for (const [collection, values] of Object.entries(state)) {
      if (collection === 'settings') continue;
      if (!allowedCollections.has(collection) || !Array.isArray(values)) {
        throw Object.assign(new Error(`Invalid record collection: ${collection}`), { status: 400 });
      }
      if(collectionModules[collection]&&!collectionEnabled(modules,collection))continue;
      for (const [index, item] of values.entries()) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw Object.assign(new Error(`Invalid record in ${collection}.`), { status: 400 });
        const id = branchRecordId(collection,item,index);
        if(collection==='customers')await upsertCustomer.run(studioId,id,JSON.stringify(item));
        else await insertCollections.run(studioId, branchId, collection, id, JSON.stringify(item));
      }
    }
    const settings = state.settings && typeof state.settings === 'object' ? state.settings : {};
    await insertCollections.run(studioId,branchId,'settings','settings',JSON.stringify(settings));
    const pricingMode=(await platformDatabase.prepare('SELECT pricing_mode FROM studios WHERE id = ?').get(studioId))?.pricing_mode||'same';
    if(pricingMode==='same'&&Object.hasOwn(state,'services')){
      const branches=await branchesSelect.all(studioId);
      for(const branch of branches){
        if(branch.id===branchId)continue;
        await database.prepare("DELETE FROM branch_records WHERE studio_id = ? AND branch_id = ? AND collection = 'services'").run(studioId,branch.id);
        for(const [index,item] of state.services.entries())await insertCollections.run(studioId,branch.id,'services',String(item.id??item.name??index),JSON.stringify(item));
      }
    }
    if(enqueueNewBills) {
      const config=await database.prepare('SELECT automation_json FROM whatsapp_config WHERE studio_id=?').get(studioId);
      let billMessagesEnabled=false;
      try { billMessagesEnabled=Boolean(JSON.parse(config?.automation_json||'{}').billEnabled); }
      catch(error) { console.error(`Invalid WhatsApp automation settings for studio ${studioId}.`,error); }
      if(billMessagesEnabled) {
        const enqueue=database.prepare(`INSERT IGNORE INTO whatsapp_deliveries(studio_id,branch_id,event_key,event_type,record_id,status)
          VALUES(?,?,?,'bill',?,'pending')`);
        for(const bill of state.bills||[]) {
          const billId=String(bill?.id||'');
          if(billId&&!previousBillIds.has(billId)&&!bill.cancelled) {
            await enqueue.run(studioId,branchId,`bill:${billId}`,billId);
          }
        }
      }
    }
    const backupDate = new Date().toISOString().slice(0, 10);
    await database.prepare(`INSERT INTO branch_backups(studio_id,branch_id,backup_date,payload) VALUES(?,?,?,?)
      ON DUPLICATE KEY UPDATE payload=VALUES(payload),updated_at=CURRENT_TIMESTAMP`).run(studioId,branchId,backupDate,JSON.stringify(state));
    await database.prepare(`DELETE FROM branch_backups WHERE studio_id = ? AND branch_id = ? AND ${backupRetention}`).run(studioId,branchId,backupDate);
  });
}

const whatsappTemplateKeys=['appointment','birthday','anniversary','bill'];
function defaultWhatsAppAutomation() {
  return {
    appointmentsEnabled:false,
    appointmentLeadHours:24,
    birthdayEnabled:false,
    anniversaryEnabled:false,
    billEnabled:false,
    greetingTime:'09:00',
    timeZone:'Asia/Kolkata',
    templates:Object.fromEntries(whatsappTemplateKeys.map((key)=>[key,{name:'',languageCode:'en_US'}]))
  };
}

function whatsappConfigForApi(row) {
  const defaults=defaultWhatsAppAutomation();
  let automation={};
  try { automation=JSON.parse(row?.automation_json||'{}'); }
  catch(error) { console.error('Stored WhatsApp automation settings are invalid.',error); }
  return {
    configured:Boolean(row?.access_token_enc),
    phoneNumberId:row?.phone_number_id||'',
    automation:{
      ...defaults,
      ...automation,
      templates:{...defaults.templates,...(automation.templates||{})}
    }
  };
}

function validateWhatsAppAutomation(value, existing) {
  const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const base=existing||defaultWhatsAppAutomation();
  const automation={
    appointmentsEnabled:input.appointmentsEnabled===undefined?Boolean(base.appointmentsEnabled):input.appointmentsEnabled===true,
    appointmentLeadHours:Number(input.appointmentLeadHours??base.appointmentLeadHours),
    birthdayEnabled:input.birthdayEnabled===undefined?Boolean(base.birthdayEnabled):input.birthdayEnabled===true,
    anniversaryEnabled:input.anniversaryEnabled===undefined?Boolean(base.anniversaryEnabled):input.anniversaryEnabled===true,
    billEnabled:input.billEnabled===undefined?Boolean(base.billEnabled):input.billEnabled===true,
    greetingTime:String(input.greetingTime??base.greetingTime),
    timeZone:String(input.timeZone??base.timeZone),
    templates:{}
  };
  if(!Number.isInteger(automation.appointmentLeadHours)||automation.appointmentLeadHours<1||automation.appointmentLeadHours>720) {
    throw Object.assign(new Error('Appointment reminder lead time must be from 1 to 720 hours.'),{status:400});
  }
  if(!/^\d{2}:\d{2}$/.test(automation.greetingTime)||Number(automation.greetingTime.slice(0,2))>23||Number(automation.greetingTime.slice(3))>59) {
    throw Object.assign(new Error('Choose a valid local greeting time.'),{status:400});
  }
  try { new Intl.DateTimeFormat('en',{timeZone:automation.timeZone}); }
  catch { throw Object.assign(new Error('Enter a valid IANA time zone, such as Asia/Kolkata.'),{status:400}); }
  for(const key of whatsappTemplateKeys) {
    const candidate=input.templates?.[key]||base.templates?.[key]||{};
    const name=String(candidate.name||'').trim();
    const languageCode=String(candidate.languageCode||'en_US').trim();
    if(name&&!/^[a-z0-9_]{1,512}$/.test(name))throw Object.assign(new Error(`The approved ${key} template name must use lowercase letters, numbers and underscores.`),{status:400});
    if(!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode))throw Object.assign(new Error(`The ${key} template language code is invalid.`),{status:400});
    automation.templates[key]={name,languageCode};
  }
  return automation;
}

async function saveWhatsAppConfig(studioId, body) {
  if(!body||typeof body!=='object'||Array.isArray(body))throw Object.assign(new Error('WhatsApp settings must be a JSON object.'),{status:400});
  const row=await database.prepare('SELECT phone_number_id,access_token_enc,automation_json FROM whatsapp_config WHERE studio_id=?').get(studioId);
  const current=whatsappConfigForApi(row);
  const phoneNumberId=String(body.phoneNumberId??row?.phone_number_id??'').trim();
  if(phoneNumberId&&!/^\d{5,32}$/.test(phoneNumberId))throw Object.assign(new Error('Enter the numeric WhatsApp phone number ID from Meta API Setup.'),{status:400});
  const automation=validateWhatsAppAutomation(body.automation,current.automation);
  const accessToken=typeof body.accessToken==='string'?body.accessToken.trim():'';
  if(accessToken.length>4096)throw Object.assign(new Error('The WhatsApp access token is too long.'),{status:400});
  if(accessToken&&!whatsappCredentialKey)throw Object.assign(new Error('Configure MAISON_CREDENTIALS_KEY before saving WhatsApp credentials.'),{status:503});
  const encryptedToken=accessToken?encryptSecret(accessToken,whatsappCredentialKey):row?.access_token_enc||'';
  const enabledTemplates=[
    automation.appointmentsEnabled&&'appointment',
    automation.birthdayEnabled&&'birthday',
    automation.anniversaryEnabled&&'anniversary',
    automation.billEnabled&&'bill'
  ].filter(Boolean);
  if(enabledTemplates.length&&(!phoneNumberId||!encryptedToken)) {
    throw Object.assign(new Error('Add the Meta phone number ID and access token before enabling automatic messages.'),{status:400});
  }
  for(const key of enabledTemplates) {
    if(!automation.templates[key].name)throw Object.assign(new Error(`Add the approved Meta template name for ${key} messages before enabling them.`),{status:400});
  }
  await database.prepare(`INSERT INTO whatsapp_config(studio_id,phone_number_id,access_token_enc,automation_json)
    VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE phone_number_id=VALUES(phone_number_id),access_token_enc=VALUES(access_token_enc),
    automation_json=VALUES(automation_json),updated_at=CURRENT_TIMESTAMP`).run(studioId,phoneNumberId,encryptedToken,JSON.stringify(automation));
  await database.prepare("UPDATE whatsapp_deliveries SET status='pending',attempts=0,last_error='',updated_at=CURRENT_TIMESTAMP WHERE studio_id=? AND status='failed'").run(studioId);
  return whatsappConfigForApi({phone_number_id:phoneNumberId,access_token_enc:encryptedToken,automation_json:JSON.stringify(automation)});
}

async function whatsAppConfigForSending(studioId) {
  const row=await database.prepare('SELECT phone_number_id,access_token_enc,automation_json FROM whatsapp_config WHERE studio_id=?').get(studioId);
  if(!row?.access_token_enc)return null;
  if(!whatsappCredentialKey)throw new Error('Configure MAISON_CREDENTIALS_KEY to decrypt WhatsApp credentials.');
  return {
    ...whatsappConfigForApi(row),
    accessToken:decryptSecret(row.access_token_enc,whatsappCredentialKey)
  };
}

async function sendAutomatedWhatsApp({studioId,branchId,eventKey,eventType,recordId,customer,parameters,config}) {
  if(!customer?.whatsappConsent||!normalizeWhatsAppRecipient(customer.whatsapp||customer.phone)) {
    await database.prepare(`UPDATE whatsapp_deliveries SET status='skipped',last_error=?,updated_at=CURRENT_TIMESTAMP
      WHERE studio_id=? AND branch_id=? AND event_key=? AND status IN ('pending','failed')`).run(
      customer?.whatsappConsent?'Customer WhatsApp number is invalid.':'Customer has not opted in to WhatsApp messages.',
      studioId,branchId,eventKey
    );
    return;
  }
  await database.prepare(`INSERT IGNORE INTO whatsapp_deliveries(studio_id,branch_id,event_key,event_type,record_id,status)
    VALUES(?,?,?,?,?,'pending')`).run(studioId,branchId,eventKey,eventType,recordId);
  const claim=await database.prepare(`UPDATE whatsapp_deliveries SET status='sending',attempts=attempts+1,last_error='',updated_at=CURRENT_TIMESTAMP
    WHERE studio_id=? AND branch_id=? AND event_key=? AND attempts<5
    AND (status IN ('pending','failed') OR (status='sending' AND updated_at<DATE_SUB(CURRENT_TIMESTAMP,INTERVAL 5 MINUTE)))`).run(studioId,branchId,eventKey);
  if(!claim.changes)return;
  try {
    const template=config.automation.templates[eventType];
    const sent=await sendWhatsAppTemplate({
      phoneNumberId:config.phoneNumberId,
      accessToken:config.accessToken,
      graphApiVersion:whatsappGraphApiVersion,
      recipient:customer.whatsapp||customer.phone,
      templateName:template.name,
      languageCode:template.languageCode,
      parameters
    });
    await database.prepare(`UPDATE whatsapp_deliveries SET status='sent',meta_message_id=?,last_error='',updated_at=CURRENT_TIMESTAMP
      WHERE studio_id=? AND branch_id=? AND event_key=?`).run(sent.messageId,studioId,branchId,eventKey);
  } catch(error) {
    const message=String(error?.message||'WhatsApp delivery failed.').slice(0,500);
    await database.prepare(`UPDATE whatsapp_deliveries SET status='failed',last_error=?,updated_at=CURRENT_TIMESTAMP
      WHERE studio_id=? AND branch_id=? AND event_key=?`).run(message,studioId,branchId,eventKey);
    console.error(`Automated WhatsApp delivery failed for studio ${studioId}, event ${eventKey}: ${message}`);
  }
}

function customerForMessage(state, record) {
  return state.customers.find((customer)=>customer.id===record.customerId)
    ||state.customers.find((customer)=>customer.name===record.customer)
    ||(record.phone?{name:record.customer,phone:record.phone}:null);
}

async function runWhatsAppAutomation(now=new Date()) {
  const studios=await platformDatabase.prepare("SELECT id FROM studios WHERE is_platform=0 AND status='active'").all();
  for(const studio of studios) {
    try {
      await withTenantDatabase(studio.id,async()=>{
        const config=await whatsAppConfigForSending(studio.id);
        if(!config)return;
        const branches=await branchesSelect.all(studio.id);
        const greetingBranchId=branches.find((branch)=>branch.is_primary)?.id||branches[0]?.id;
        for(const branch of branches) {
          if(!branch.active)continue;
          const state=await loadBranchState(studio.id,branch.id);
          const settings=state.settings||{};
          const automation=config.automation;
          const nowLocal=localDateParts(now,automation.timeZone);
          if(automation.appointmentsEnabled) {
            for(const appointment of state.appointments||[]) {
              if(!['Booked','Confirmed'].includes(appointment.status))continue;
              const appointmentAt=localDateTimeToUtc(appointment.date,appointment.time,automation.timeZone);
              if(!appointmentAt||appointmentAt<=now)continue;
              const dueAt=new Date(appointmentAt.getTime()-automation.appointmentLeadHours*60*60*1000);
              if(now<dueAt)continue;
              const customer=customerForMessage(state,appointment);
              if(!customer?.whatsappConsent)continue;
              const service=(appointment.services||[appointment.service]).filter(Boolean).join(', ');
              const id=String(appointment.id||'');
              if(!id)continue;
              await sendAutomatedWhatsApp({
                studioId:studio.id,branchId:branch.id,eventKey:`appointment:${id}:${automation.appointmentLeadHours}h`,
                eventType:'appointment',recordId:id,customer,
                parameters:[customer.name||appointment.customer||'there',settings.name||'the studio',service,appointment.date,appointment.time],
                config
              });
            }
          }
          if(branch.id===greetingBranchId) {
            for(const [type,enabled,field,occasion] of [
              ['birthday',automation.birthdayEnabled,'birthday','birthday'],
              ['anniversary',automation.anniversaryEnabled,'anniversary','anniversary']
            ]) {
              if(!enabled||nowLocal.time<automation.greetingTime)continue;
              for(const customer of state.customers||[]) {
                const date=String(customer[field]||'');
                if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(5)!==nowLocal.date.slice(5)||!customer.whatsappConsent)continue;
                const customerId=String(customer.id||customer.name||'');
                if(!customerId)continue;
                await sendAutomatedWhatsApp({
                  studioId:studio.id,branchId:branch.id,eventKey:`${type}:${customerId}:${nowLocal.date}`,
                  eventType:type,recordId:customerId,customer,
                  parameters:[customer.name||'there',settings.name||'the studio',occasion],
                  config
                });
              }
            }
          }
          const billDeliveries=await database.prepare(`SELECT event_key,record_id,status FROM whatsapp_deliveries
            WHERE studio_id=? AND branch_id=? AND event_type='bill' AND status IN ('pending','failed') AND attempts<5`).all(studio.id,branch.id);
          for(const delivery of billDeliveries) {
            if(!automation.billEnabled) {
              await database.prepare("UPDATE whatsapp_deliveries SET status='skipped',last_error='Bill messaging is disabled.',updated_at=CURRENT_TIMESTAMP WHERE studio_id=? AND branch_id=? AND event_key=? AND status IN ('pending','failed')").run(studio.id,branch.id,delivery.event_key);
              continue;
            }
            const bill=(state.bills||[]).find((item)=>String(item.id)===delivery.record_id);
            if(!bill||bill.cancelled) {
              await database.prepare("UPDATE whatsapp_deliveries SET status='skipped',last_error='Bill is unavailable or cancelled.',updated_at=CURRENT_TIMESTAMP WHERE studio_id=? AND branch_id=? AND event_key=?").run(studio.id,branch.id,delivery.event_key);
              continue;
            }
            const customer=customerForMessage(state,bill)||{name:bill.customer,phone:bill.mobile};
            await sendAutomatedWhatsApp({
              studioId:studio.id,branchId:branch.id,eventKey:delivery.event_key,
              eventType:'bill',recordId:delivery.record_id,customer,
              parameters:[customer.name||bill.customer||'there',settings.name||'the studio',String(bill.id),String(bill.service||''),String(bill.date||''),String(bill.total??'')],
              config
            });
          }
        }
      });
    } catch(error) {
      console.error(`WhatsApp automation scan failed for studio ${studio.id}.`,error);
    }
  }
}

async function serveStatic(pathname, response) {
  const publicFiles = new Map([
    ['/', ['index.html', 'text/html; charset=utf-8']],
    ['/index.html', ['index.html', 'text/html; charset=utf-8']],
    ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
    ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
    ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]
  ]);
  const entry = publicFiles.get(pathname);
  if (!entry) return false;
  const [filename, contentType] = entry;
  try {
    const content = await readFile(path.join(root, filename));
    response.writeHead(200, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    response.end(content);
  } catch (error) {
    console.error(`Could not read ${filename}:`, error);
    json(response, 500, { error: 'Could not load the app.' });
  }
  return true;
}

async function handle(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const { pathname } = url;
  try {
    if (request.method === 'GET' && await serveStatic(pathname, response)) return;
    if (!pathname.startsWith('/api/')) return json(response, 404, { error: 'Not found.' });

    if(request.method==='GET'&&pathname==='/api/context'){
      const context=await hostContext(request);
      if(context.kind==='invalid')return json(response,404,{error:'This host is not configured for the parlour platform.'});
      if(context.kind==='admin')return json(response,200,{kind:'admin',needsSetup:(await statements.superAdminCount.get()).count===0,setupKeyRequired:Boolean(process.env.SUPER_ADMIN_SETUP_KEY),localDemoAvailable:process.env.NODE_ENV!=='production'&&['127.0.0.1','localhost','::1'].includes(host),modules:moduleCatalog});
      if(!context.tenant)return json(response,404,{error:'No parlour is configured for this subdomain.'});
      const portPart=/:\d+$/.exec(request.headers.host||'')?.[0]||'';
      const tenantHost=platformBaseDomain?`${context.tenant.slug}.${platformBaseDomain}`:`${context.tenant.slug}.localhost${portPart}`;
      const protocol=process.env.NODE_ENV==='production'?'https':'http';
      return json(response,200,{kind:'tenant',tenant:{name:context.tenant.name,slug:context.tenant.slug,status:context.tenant.status,logoData:context.tenant.logo_data,modules:await modulesForStudio(context.tenant.id),url:`${protocol}://${tenantHost}`}});
    }

    if(request.method==='GET'&&pathname==='/api/setup-state'){
      if((await hostContext(request)).kind!=='admin')return json(response,404,{error:'Platform setup is available only on the admin host.'});
      return json(response,200,{needsSetup:(await statements.superAdminCount.get()).count===0});
    }

    if(request.method==='POST'&&pathname==='/api/platform/setup'){
      if((await hostContext(request)).kind!=='admin')return json(response,404,{error:'Platform setup is available only on the admin host.'});
      if((await statements.superAdminCount.get()).count!==0)return json(response,409,{error:'The Super Admin is already configured.'});
      const body=await readBody(request);
      if(process.env.NODE_ENV==='production'&&!process.env.SUPER_ADMIN_SETUP_KEY)return json(response,503,{error:'Set SUPER_ADMIN_SETUP_KEY before initializing the production platform.'});
      if(process.env.SUPER_ADMIN_SETUP_KEY&&!secretsMatch(body.setupKey,process.env.SUPER_ADMIN_SETUP_KEY))return json(response,403,{error:'The platform setup key is incorrect.'});
      const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
      const validation=validateCredentials(email,body.password);
      if(validation)return json(response,400,{error:validation});
      try{
        const session=await database.transaction(async ()=>{
          const studioId=await platformStudioId(true);
          const salt=randomBytes(16).toString('hex');
          const created=await statements.insertPlatformAdmin.run(studioId,email,salt,passwordHash(body.password,salt));
          return await createSession(created.lastInsertRowid);
        });
        return json(response,201,{user:{email,role:'SuperAdmin'}},{'Set-Cookie':sessionCookie(session.token,Math.floor(sessionDuration/1000))});
      }catch(error){
        if(error.code==='ER_DUP_ENTRY')return json(response,409,{error:'That email already has an account.'});
        throw error;
      }
    }

    if(request.method==='POST'&&pathname==='/api/setup')return json(response,410,{error:'Parlour self-registration is disabled. A Super Admin must onboard each parlour.'});

    if (request.method === 'POST' && pathname === '/api/login') {
      const context=await hostContext(request);
      if(context.kind==='invalid')return json(response,404,{error:'This host is not configured for the parlour platform.'});
      if(context.kind==='tenant'&&!context.tenant)return json(response,404,{error:'No parlour is configured for this subdomain.'});
      if(context.kind==='tenant'&&context.tenant.status!=='active')return json(response,403,{error:'This parlour account is currently suspended.'});
      const body = await readBody(request);
      const identifier=typeof body.identifier==='string'?body.identifier.trim():typeof body.email==='string'?body.email.trim():'';
      if (!identifier || typeof body.password !== 'string') return json(response, 400, { error: 'Email or phone and password are required.' });
      let user = await statements.userByEmail.get(identifier.toLowerCase());
      if(!user&&context.kind==='tenant'){
        const phone=identifier.replace(/\D/g,'');
        if(/^\d{7,15}$/.test(phone))user=await statements.userByPhoneInStudio.get(phone,context.tenant.id);
      }
      const candidate = passwordHash(body.password.slice(0, 200), user?.password_salt || 'beau-sense-invalid-user-salt');
      const correct = user ? timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(user.password_hash, 'hex')) : false;
      if (!correct) return json(response, 401, { error: 'Email or password is incorrect.' });
      if(context.kind==='admin'&&user.role!=='SuperAdmin')return json(response,403,{error:'Use the parlour subdomain assigned to this account.'});
      if(context.kind==='tenant'&&(user.role==='SuperAdmin'||user.studio_id!==context.tenant.id))return json(response,403,{error:'These credentials do not belong to this parlour.'});
      const session = await createSession(user.id);
      return json(response, 200, { user: { id: user.id, email: user.email, role: user.role, staffName:user.staff_name, allowedBranchIds:JSON.parse(user.allowed_branch_ids||'[]'), studioName: user.studio_name } }, { 'Set-Cookie': sessionCookie(session.token, Math.floor(sessionDuration / 1000)) });
    }

    if (request.method === 'POST' && pathname === '/api/logout') {
      const token = cookieValue(request, cookieName);
      if (token) await statements.deleteSession.run(hashToken(token));
      return json(response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
    }

    const context=await hostContext(request);
    if(context.kind==='invalid')return json(response,404,{error:'This host is not configured for the parlour platform.'});
    if(context.kind==='tenant'&&!context.tenant)return json(response,404,{error:'No parlour is configured for this subdomain.'});
    if(context.kind==='tenant'&&context.tenant.status!=='active')return json(response,403,{error:'This parlour account is currently suspended.'});
    const user = await currentUser(request);
    if (!user) return json(response, 401, { error: 'Please sign in to continue.' });
    if(context.kind==='admin'&&user.role!=='SuperAdmin')return json(response,403,{error:'A Super Admin account is required on the admin host.'});
    if(context.kind==='tenant'&&(user.role==='SuperAdmin'||user.studio_id!==context.tenant.id))return json(response,403,{error:'This session does not belong to the requested parlour.'});
    if (request.method === 'GET' && pathname === '/api/session') {
      return json(response, 200, { user: { id: user.id, email: user.email, role: user.role, staffName:user.staff_name, allowedBranchIds:JSON.parse(user.allowed_branch_ids||'[]'), studioName: user.studio_name, enabledModules:context.kind==='tenant'?await modulesForStudio(user.studio_id):[] } });
    }
    if(pathname==='/api/whatsapp/config'&&context.kind==='tenant') {
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can manage WhatsApp integration settings.'});
      if(request.method==='GET') {
        return await withTenantDatabase(user.studio_id,async()=>{
          const row=await database.prepare('SELECT phone_number_id,access_token_enc,automation_json FROM whatsapp_config WHERE studio_id=?').get(user.studio_id);
          return json(response,200,whatsappConfigForApi(row));
        });
      }
      if(request.method==='PUT') {
        const body=await readBody(request);
        return await withTenantDatabase(user.studio_id,async()=>{
          const config=await saveWhatsAppConfig(user.studio_id,body);
          return json(response,200,config);
        });
      }
      if(request.method==='DELETE') {
        return await withTenantDatabase(user.studio_id,async()=>{
          await database.prepare("UPDATE whatsapp_deliveries SET status='skipped',last_error='WhatsApp integration was disconnected.',updated_at=CURRENT_TIMESTAMP WHERE studio_id=? AND status IN ('pending','failed','sending')").run(user.studio_id);
          await database.prepare('DELETE FROM whatsapp_config WHERE studio_id=?').run(user.studio_id);
          return json(response,200,{ok:true});
        });
      }
    }
    if(context.kind==='admin'){
      if(pathname==='/api/admin/modules'&&request.method==='GET')return json(response,200,{modules:moduleCatalog,localSharedDatabase});
      if(pathname==='/api/admin/parlours'&&request.method==='GET'){
        const studios=await platformDatabase.prepare(`SELECT studios.id,studios.name,studios.slug,studios.status,studios.logo_data,studios.modules_json,studios.created_at,
          (SELECT email FROM users WHERE users.studio_id=studios.id AND users.role='Owner' ORDER BY users.id LIMIT 1) AS owner_email
          FROM studios WHERE studios.is_platform=0 ORDER BY studios.created_at DESC,studios.id DESC`).all();
        const parlours=[];
        for(const studio of studios)parlours.push({
          id:studio.id,name:studio.name,slug:studio.slug,status:studio.status,logoData:studio.logo_data,modules:await modulesForStudio(studio.id),createdAt:studio.created_at,ownerEmail:studio.owner_email||''
        });
        return json(response,200,{parlours});
      }
      if(pathname==='/api/admin/parlours'&&request.method==='POST'){
        const body=await readBody(request);
        const name=typeof body.name==='string'?body.name.trim().slice(0,100):'';
        const slug=slugify(body.slug||name);
        const email=typeof body.ownerEmail==='string'?body.ownerEmail.trim().toLowerCase():'';
        const validation=validateCredentials(email,body.ownerPassword);
        if(!name)return json(response,400,{error:'Parlour name is required.'});
        if(!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)||['admin','platform'].includes(slug))return json(response,400,{error:'Choose a valid, non-reserved subdomain slug.'});
        if(validation)return json(response,400,{error:`First owner: ${validation}`});
        const modules=normalizeModules(body.modules);
        if(!modules)return json(response,400,{error:'Choose valid modules for this parlour.'});
        const logoData=validateLogoData(body.logoData||'');
        if(typeof logoData!=='string')return json(response,400,{error:logoData.error});
        const tenantDatabaseName=typeof body.tenantDatabaseName==='string'?body.tenantDatabaseName.trim():'';
        const tenantDatabaseUser=typeof body.tenantDatabaseUser==='string'?body.tenantDatabaseUser.trim():'';
        const tenantDatabasePassword=typeof body.tenantDatabasePassword==='string'?body.tenantDatabasePassword:'';
        if(!localSharedDatabase&&!/^[A-Za-z0-9_]{1,64}$/.test(tenantDatabaseName))return json(response,400,{error:'Enter a valid MySQL database name (letters, numbers and underscores only).'});
        if(!localSharedDatabase&&!/^[A-Za-z0-9_]{1,32}$/.test(tenantDatabaseUser))return json(response,400,{error:'Enter a valid MySQL database username (letters, numbers and underscores only).'});
        if(!localSharedDatabase&&(!tenantDatabasePassword||tenantDatabasePassword.length>256))return json(response,400,{error:'Enter a database password of 1 to 256 characters.'});
        const tenantDatabaseConfig={
          host:platformDatabaseConfig.host,
          port:platformDatabaseConfig.port,
          ssl:platformDatabaseConfig.ssl,
          user:tenantDatabaseUser,
          password:tenantDatabasePassword,
          database:tenantDatabaseName
        };
        if(!localSharedDatabase){
          try{await verifyTenantDatabase(tenantDatabaseConfig);}
          catch(error){
            console.error('Could not connect to the parlour database.',error);
            return json(response,400,{error:'Could not connect to that parlour database. Check the database name, username, password and user privileges.'});
          }
        }
        let createdStudioId;
        try{
          const result=await platformDatabase.transaction(async ()=>{
            const createdStudio=await statements.insertStudio.run(name,slug,'active',logoData,JSON.stringify(modules),localSharedDatabase?null:tenantDatabaseName,localSharedDatabase?null:tenantDatabaseUser,localSharedDatabase?null:encryptSecret(tenantDatabasePassword,credentialKey));
            const salt=randomBytes(16).toString('hex');
            const createdOwner=await statements.insertUser.run(createdStudio.lastInsertRowid,email,salt,passwordHash(body.ownerPassword,salt));
            if(localSharedDatabase){
              await platformDatabase.prepare('INSERT INTO tenant_studios(id) VALUES(?)').run(createdStudio.lastInsertRowid);
              await platformDatabase.prepare('INSERT INTO studio_branches(studio_id,id,name,is_primary) VALUES(?,?,?,1)').run(createdStudio.lastInsertRowid,'main',name);
            }
            return {studioId:createdStudio.lastInsertRowid,ownerId:createdOwner.lastInsertRowid};
          });
          createdStudioId=result.studioId;
          if(!localSharedDatabase){
            const tenantDatabase=createDatabase(tenantDatabaseConfig);
            try{
              await initializeTenantSchema(tenantDatabase,result.studioId);
              await tenantDatabase.prepare('INSERT INTO studio_branches(studio_id,id,name,is_primary) VALUES(?,?,?,1)').run(result.studioId,'main',name);
            }finally{await tenantDatabase.close();}
          }
          return json(response,201,{parlour:{id:result.studioId,name,slug,status:'active',modules,logoData,ownerEmail:email},owner:{id:result.ownerId,email}});
        }catch(error){
          if(createdStudioId)await platformDatabase.prepare('DELETE FROM studios WHERE id=?').run(createdStudioId);
          if(error.code==='ER_DUP_ENTRY'){
            if(error.message.includes('studios_slug_idx'))return json(response,409,{error:'That subdomain is already assigned.'});
            if(error.message.includes('studios_tenant_db_idx'))return json(response,409,{error:'That database is already assigned to another parlour.'});
            return json(response,409,{error:'That email already has an account.'});
          }
          throw error;
        }
      }
      const parlourRoute=pathname.match(/^\/api\/admin\/parlours\/(\d+)$/);
      if(parlourRoute&&request.method==='PATCH'){
        const id=Number(parlourRoute[1]);
        const current=await platformDatabase.prepare('SELECT id,name,status,logo_data,modules_json FROM studios WHERE id=? AND is_platform=0').get(id);
        if(!current)return json(response,404,{error:'Parlour not found.'});
        const body=await readBody(request);
        const name=body.name===undefined?current.name:(typeof body.name==='string'?body.name.trim().slice(0,100):'');
        const status=body.status===undefined?current.status:body.status;
        const modules=body.modules===undefined?await modulesForStudio(id):normalizeModules(body.modules);
        const logoData=body.logoData===undefined?current.logo_data:validateLogoData(body.logoData);
        if(!name)return json(response,400,{error:'Parlour name is required.'});
        if(!['active','suspended'].includes(status))return json(response,400,{error:'Status must be active or suspended.'});
        if(!modules)return json(response,400,{error:'Choose valid modules for this parlour.'});
        if(typeof logoData!=='string')return json(response,400,{error:logoData.error});
        await platformDatabase.prepare('UPDATE studios SET name=?,status=?,logo_data=?,modules_json=? WHERE id=? AND is_platform=0').run(name,status,logoData,JSON.stringify(modules),id);
        return json(response,200,{ok:true});
      }
      if(pathname==='/api/admin/logout'&&request.method==='POST'){
        const token=cookieValue(request,cookieName);
        if(token)await statements.deleteSession.run(hashToken(token));
        return json(response,200,{ok:true},{'Set-Cookie':sessionCookie('',0)});
      }
      return json(response,404,{error:'Admin API route not found.'});
    }
    return await withTenantDatabase(user.studio_id,async()=>{
    if(pathname==='/api/branches'&&request.method==='GET'){
      await ensureStudioBranches(user.studio_id);
      const allBranches=await branchesSelect.all(user.studio_id);
      const branches=allBranches.filter((branch)=>branchAllowed(user,branch.id,allBranches));
      const pricingMode=user.pricing_mode||'same';
      return json(response,200,{branches:branches.map((branch)=>({id:branch.id,name:branch.name,address:branch.address,phone:branch.phone,manager:branch.manager,openingHours:branch.opening_hours,gstNumber:branch.gst_number,active:Boolean(branch.active),isPrimary:Boolean(branch.is_primary)})),pricingMode});
    }
    if(pathname==='/api/branches'&&request.method==='POST'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can add a branch.'});
      const body=await readBody(request);
      const name=typeof body.name==='string'?body.name.trim().slice(0,100):'';
      if(!name)return json(response,400,{error:'Branch name is required.'});
      const id=`BR-${randomBytes(6).toString('hex')}`;
      try{
        await database.prepare(`INSERT INTO studio_branches(studio_id,id,name,address,phone,manager,opening_hours,gst_number)
          VALUES(?,?,?,?,?,?,?,?)`).run(user.studio_id,id,name,String(body.address||'').trim().slice(0,250),String(body.phone||'').trim().slice(0,40),String(body.manager||'').trim().slice(0,100),String(body.openingHours||'').trim().slice(0,200),String(body.gstNumber||'').trim().slice(0,40));
      }catch(error){if(error.code==='ER_DUP_ENTRY')return json(response,409,{error:'A branch already uses that name.'});throw error;}
      return json(response,201,{branch:{id,name,address:body.address||'',phone:body.phone||'',manager:body.manager||'',openingHours:body.openingHours||'',gstNumber:body.gstNumber||'',active:true,isPrimary:false}});
    }
    const branchRoute=pathname.match(/^\/api\/branches\/([A-Za-z0-9-]+)$/);
    if(branchRoute&&request.method==='PATCH'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can update branch settings.'});
      const body=await readBody(request);
      const branch=await branchSelect.get(user.studio_id,branchRoute[1]);
      if(!branch)return json(response,404,{error:'Branch not found.'});
      if(body.active!==undefined&&typeof body.active!=='boolean')return json(response,400,{error:'Branch status must be active or inactive.'});
      const active=body.active===undefined?Boolean(branch.active):body.active;
      if(!active&&branch.is_primary)return json(response,400,{error:'The primary branch cannot be deactivated.'});
      if(!active&&(await branchesSelect.all(user.studio_id)).filter((item)=>item.active).length<=1)return json(response,400,{error:'At least one branch must remain active.'});
      const updates={name:String(body.name??branch.name).trim().slice(0,100),address:String(body.address??branch.address).trim().slice(0,250),phone:String(body.phone??branch.phone).trim().slice(0,40),manager:String(body.manager??branch.manager).trim().slice(0,100),openingHours:String(body.openingHours??branch.opening_hours).trim().slice(0,200),gstNumber:String(body.gstNumber??branch.gst_number).trim().slice(0,40),active:active?1:0};
      if(!updates.name)return json(response,400,{error:'Branch name is required.'});
      try{await database.prepare(`UPDATE studio_branches SET name=?,address=?,phone=?,manager=?,opening_hours=?,gst_number=?,active=? WHERE studio_id=? AND id=?`).run(updates.name,updates.address,updates.phone,updates.manager,updates.openingHours,updates.gstNumber,updates.active,user.studio_id,branch.id);}
      catch(error){if(error.code==='ER_DUP_ENTRY')return json(response,409,{error:'A branch already uses that name.'});throw error;}
      return json(response,200,{ok:true});
    }
    if(pathname==='/api/branches/pricing'&&request.method==='PUT'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can change pricing policy.'});
      if(!(await modulesForStudio(user.studio_id)).includes('services'))return json(response,403,{error:'The services module is not enabled for this parlour.'});
      const body=await readBody(request);
      if(!['same','branch-specific'].includes(body.mode))return json(response,400,{error:'Pricing mode must be same or branch-specific.'});
      await database.transaction(async ()=>{
        await lockStudio(user.studio_id);
        if(body.mode==='same'){
          const primary=(await branchesSelect.all(user.studio_id)).find((branch)=>branch.is_primary);
          const services=(await branchRecordsSelect.all(user.studio_id,primary.id)).filter((row)=>row.collection==='services');
          for(const branch of await branchesSelect.all(user.studio_id)){
            if(branch.id===primary.id)continue;
            await database.prepare("DELETE FROM branch_records WHERE studio_id=? AND branch_id=? AND collection='services'").run(user.studio_id,branch.id);
            for(const service of services)await database.prepare('INSERT INTO branch_records(studio_id,branch_id,collection,record_id,payload) VALUES(?,?,?,?,?)').run(user.studio_id,branch.id,'services',service.record_id,service.payload);
          }
        }else{
          const primary=(await branchesSelect.all(user.studio_id)).find((branch)=>branch.is_primary);
          const services=(await branchRecordsSelect.all(user.studio_id,primary.id)).filter((row)=>row.collection==='services');
          for(const branch of await branchesSelect.all(user.studio_id)){
            if(branch.id===primary.id||(await branchRecordsSelect.all(user.studio_id,branch.id)).some((row)=>row.collection==='services'))continue;
            for(const service of services)await database.prepare('INSERT INTO branch_records(studio_id,branch_id,collection,record_id,payload) VALUES(?,?,?,?,?)').run(user.studio_id,branch.id,'services',service.record_id,service.payload);
          }
        }
      });
      await platformDatabase.prepare('UPDATE studios SET pricing_mode=? WHERE id=?').run(body.mode,user.studio_id);
      return json(response,200,{ok:true,mode:body.mode});
    }
    if(pathname==='/api/branches/summary'&&request.method==='GET'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can view consolidated branch totals.'});
      if(!(await modulesForStudio(user.studio_id)).includes('reports'))return json(response,403,{error:'The reports module is not enabled for this parlour.'});
      await ensureStudioBranches(user.studio_id);
      const month=url.searchParams.get('month')||new Date().toISOString().slice(0,7);
      if(!/^\d{4}-\d{2}$/.test(month))return json(response,400,{error:'Choose a valid reporting month.'});
      const modules=new Set(await modulesForStudio(user.studio_id));
      const branches=[];
      for(const branch of (await branchesSelect.all(user.studio_id)).filter((item)=>item.active)){
        const state=await loadBranchState(user.studio_id,branch.id);
        const bills=modules.has('billing')?(state.bills||[]).filter((bill)=>String(bill.date||'').startsWith(month)&&!bill.cancelled):[];
        const sales=bills.reduce((sum,bill)=>sum+Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)),0);
        const expenses=modules.has('finance')?(state.expenses||[]).filter((item)=>String(item.date||'').startsWith(month)).reduce((sum,item)=>sum+Number(item.amount||0),0):0;
        const appointments=modules.has('appointments')?(state.appointments||[]).filter((item)=>String(item.date||'').startsWith(month)&&item.status!=='Cancelled').length:0;
        const customers=new Set(bills.map((bill)=>bill.customerId||bill.customer)).size;
        const lowStock=modules.has('inventory')?(state.products||[]).filter((product)=>Number(product.stock||0)<=Number(product.minimum||0)).length:0;
        const serviceTotals=new Map();
        if(modules.has('services'))for(const bill of bills)for(const line of (bill.lineItems||[]).filter((item)=>item.type==='Service'))serviceTotals.set(line.name,(serviceTotals.get(line.name)||0)+Number(line.quantity||1));
        branches.push({id:branch.id,name:branch.name,sales,expenses,customers,appointments,lowStock,topService:[...serviceTotals].sort((a,b)=>b[1]-a[1])[0]?.[0]||'—'});
      }
      return json(response,200,{month,branches,totals:{sales:branches.reduce((sum,item)=>sum+item.sales,0),expenses:branches.reduce((sum,item)=>sum+item.expenses,0),customers:modules.has('crm')?(await centralCustomersSelect.all(user.studio_id)).length:0,appointments:branches.reduce((sum,item)=>sum+item.appointments,0),lowStock:branches.reduce((sum,item)=>sum+item.lowStock,0),bestBranch:branches.slice().sort((a,b)=>b.sales-a.sales)[0]?.name||'—'}});
    }
    if(pathname==='/api/transfers'&&request.method==='POST'){
      if(!(await modulesForStudio(user.studio_id)).includes('inventory'))return json(response,403,{error:'The inventory module is not enabled for this parlour.'});
      const body=await readBody(request);
      const sourceId=String(body.sourceBranchId||''),destinationId=String(body.destinationBranchId||''),productId=String(body.productId||'');
      const quantity=Number(body.quantity);
      if(!sourceId||!destinationId||sourceId===destinationId)return json(response,400,{error:'Choose two different branches.'});
      if(!Number.isInteger(quantity)||quantity<1)return json(response,400,{error:'Transfer quantity must be a positive whole number.'});
      await ensureStudioBranches(user.studio_id);
      const studioBranches=await branchesSelect.all(user.studio_id);
      const sourceBranch=await branchSelect.get(user.studio_id,sourceId),destinationBranch=await branchSelect.get(user.studio_id,destinationId);
      if(!sourceBranch?.active||!destinationBranch?.active)return json(response,404,{error:'Source or destination branch is inactive or unavailable.'});
      if(!branchAllowed(user,sourceId,studioBranches)||!branchAllowed(user,destinationId,studioBranches))return json(response,403,{error:'You need access to both branches to transfer stock.'});
      if(user.role==='Receptionist')return json(response,403,{error:'Only a manager or owner can transfer stock.'});
      return await database.transaction(async ()=>{
      await lockStudio(user.studio_id);
      const source=await loadBranchState(user.studio_id,sourceId),destination=await loadBranchState(user.studio_id,destinationId);
      const sourceProduct=(source.products||[]).find((item)=>item.id===productId);
      const destinationProduct=(destination.products||[]).find((item)=>item.id===productId);
      if(!sourceProduct||!destinationProduct)return json(response,404,{error:'The product must exist in both branch catalogues.'});
      if(quantity>Number(sourceProduct.stock||0))return json(response,400,{error:`Only ${sourceProduct.stock} units are available at the source branch.`});
      sourceProduct.batches||=[];
      if(!sourceProduct.batches.length&&Number(sourceProduct.stock||0)>0)sourceProduct.batches=[{id:`BATCH-LEGACY-${productId}`,batch:'Legacy stock',remaining:Number(sourceProduct.stock),cost:Number(sourceProduct.cost||0),expiry:sourceProduct.expiry||''}];
      let remaining=quantity;
      const allocations=[];
      for(const batch of sourceProduct.batches.filter((item)=>Number(item.remaining||0)>0).sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31'))){
        const moved=Math.min(remaining,Number(batch.remaining||0));
        if(moved){batch.remaining-=moved;allocations.push({...batch,remaining:moved});remaining-=moved;}
        if(!remaining)break;
      }
      if(remaining)return json(response,409,{error:'Source batch balances do not match available stock. Reconcile inventory before transferring.'});
      const transferId=`TR-${randomBytes(8).toString('hex')}`;
      sourceProduct.stock=Number(sourceProduct.stock)-quantity;
      destinationProduct.batches||=[];
      for(const allocation of allocations)destinationProduct.batches.push({id:`${transferId}-${allocation.id||randomBytes(3).toString('hex')}`,batch:allocation.batch||`Transfer ${transferId}`,remaining:allocation.remaining,cost:Number(allocation.cost??sourceProduct.cost??0),expiry:allocation.expiry||''});
      destinationProduct.stock=Number(destinationProduct.stock||0)+quantity;
      source.stockMovements||=[];destination.stockMovements||=[];
      const date=body.date===undefined?new Date().toISOString().slice(0,10):String(body.date);
      const transferDate=new Date(`${date}T00:00:00.000Z`);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(transferDate.getTime())||transferDate.toISOString().slice(0,10)!==date)return json(response,400,{error:'Transfer date must be a valid calendar date.'});
      source.stockMovements.unshift({id:`${transferId}-OUT`,productId,product:sourceProduct.name,quantity:-quantity,movement:'Branch transfer out',date,branchId:sourceId,transferId,destination:destinationBranch.name,note:String(body.note||'').slice(0,500),batchAllocations:allocations.map((item)=>({batch:item.batch,quantity:item.remaining,expiry:item.expiry||''}))});
      destination.stockMovements.unshift({id:`${transferId}-IN`,productId,product:destinationProduct.name,quantity,movement:'Branch transfer in',date,branchId:destinationId,transferId,source:sourceBranch.name,note:String(body.note||'').slice(0,500),batchAllocations:allocations.map((item)=>({batch:item.batch,quantity:item.remaining,expiry:item.expiry||''}))});
      const upsert=database.prepare(`INSERT INTO branch_records(studio_id,branch_id,collection,record_id,payload) VALUES(?,?,?,?,?)
        ON DUPLICATE KEY UPDATE payload=VALUES(payload),updated_at=CURRENT_TIMESTAMP`);
      for(const [branchId,branchState,product,movement] of [[sourceId,source,sourceProduct,source.stockMovements[0]],[destinationId,destination,destinationProduct,destination.stockMovements[0]]]){
        await upsert.run(user.studio_id,branchId,'products',productId,JSON.stringify(product));
        await upsert.run(user.studio_id,branchId,'stockMovements',movement.id,JSON.stringify(movement));
        const backupDate=new Date().toISOString().slice(0,10);
        await database.prepare(`INSERT INTO branch_backups(studio_id,branch_id,backup_date,payload) VALUES(?,?,?,?)
          ON DUPLICATE KEY UPDATE payload=VALUES(payload),updated_at=CURRENT_TIMESTAMP`).run(user.studio_id,branchId,backupDate,JSON.stringify(branchState));
        await database.prepare(`DELETE FROM branch_backups WHERE studio_id=? AND branch_id=? AND ${backupRetention}`).run(user.studio_id,branchId,backupDate);
      }
      return json(response,201,{ok:true,transferId,quantity,product:sourceProduct.name,source:sourceBranch.name,destination:destinationBranch.name});
      });
    }
    if(pathname==='/api/users'&&request.method==='GET'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can manage sign-in accounts.'});
      return json(response,200,{users:await statements.usersByStudio.all(user.studio_id)});
    }
    if(pathname==='/api/users'&&request.method==='POST'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can create sign-in accounts.'});
      const body=await readBody(request);
      const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
      const phone=typeof body.phone==='string'?body.phone.replace(/\D/g,''):'';
      const validation=validateTeamCredentials(email,phone,body.password);
      if(validation)return json(response,400,{error:validation});
      if(!['Manager','Receptionist'].includes(body.role))return json(response,400,{error:'Choose the Manager or Receptionist role.'});
      const staffName=typeof body.staffName==='string'?body.staffName.trim().slice(0,100):'';
      await ensureStudioBranches(user.studio_id);
      const requestedBranches=Array.isArray(body.branchIds)?[...new Set(body.branchIds.filter((id)=>typeof id==='string'))]:[];
      const activeBranches=(await branchesSelect.all(user.studio_id)).filter((branch)=>branch.active).map((branch)=>branch.id);
      const allowedBranches=requestedBranches.length?requestedBranches:activeBranches.slice(0,1);
      if(!allowedBranches.length||allowedBranches.some((id)=>!activeBranches.includes(id)))return json(response,400,{error:'Select one or more active branches for this account.'});
      const salt=randomBytes(16).toString('hex');
      try{await statements.insertAccount.run(user.studio_id,email||null,phone||null,salt,passwordHash(body.password,salt),body.role,staffName,JSON.stringify(allowedBranches));}
      catch(error){if(error.code==='ER_DUP_ENTRY')return json(response,409,{error:'That email or phone already has an account.'});throw error;}
      return json(response,201,{user:(await statements.usersByStudio.all(user.studio_id)).find((account)=>(email&&account.email===email)||(phone&&account.phone===phone))});
    }
    const userRoute=pathname.match(/^\/api\/users\/(\d+)$/);
    if(userRoute&&request.method==='PATCH'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can update sign-in account access.'});
      const targetId=Number(userRoute[1]);
      const target=await platformDatabase.prepare('SELECT id,role FROM users WHERE id=? AND studio_id=?').get(targetId,user.studio_id);
      if(!target)return json(response,404,{error:'Sign-in account not found.'});
      if(target.role==='Owner')return json(response,403,{error:'Owner account access cannot be changed here.'});
      const body=await readBody(request);
      if(!['Manager','Receptionist'].includes(body.role))return json(response,400,{error:'Choose the Manager or Receptionist role.'});
      await ensureStudioBranches(user.studio_id);
      const activeBranches=(await branchesSelect.all(user.studio_id)).filter((branch)=>branch.active).map((branch)=>branch.id);
      const requestedBranches=Array.isArray(body.branchIds)?[...new Set(body.branchIds.filter((id)=>typeof id==='string'))]:[];
      if(!requestedBranches.length||requestedBranches.some((id)=>!activeBranches.includes(id)))return json(response,400,{error:'Select one or more active branches for this account.'});
      await statements.updateAccountAccess.run(body.role,JSON.stringify(requestedBranches),targetId,user.studio_id);
      return json(response,200,{user:(await statements.usersByStudio.all(user.studio_id)).find((account)=>account.id===targetId)});
    }
    if(userRoute&&request.method==='DELETE'){
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can remove sign-in accounts.'});
      const targetId=Number(userRoute[1]);
      if(targetId===user.id)return json(response,400,{error:'You cannot remove your own active account.'});
      const target=await platformDatabase.prepare('SELECT role FROM users WHERE id = ? AND studio_id = ?').get(targetId,user.studio_id);
      if(!target)return json(response,404,{error:'Sign-in account not found.'});
      if(target.role==='Owner')return json(response,403,{error:'The owner account cannot be removed here.'});
      await statements.deleteAccount.run(targetId,user.studio_id);
      return json(response,200,{ok:true});
    }
    if (request.method === 'GET' && pathname === '/api/backups') {
      const branch=await resolveBranch(user,url.searchParams);
      const backups=await database.prepare('SELECT backup_date,updated_at FROM branch_backups WHERE studio_id=? AND branch_id=? ORDER BY backup_date DESC LIMIT 30').all(user.studio_id,branch.id);
      return json(response, 200, { backups: backups.map((backup) => ({ date: backup.backup_date, updatedAt: backup.updated_at })) });
    }
    if (request.method === 'POST' && pathname === '/api/restore-backup') {
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can restore a backup.'});
      const branch=await resolveBranch(user,url.searchParams);
      const body = await readBody(request);
      if (typeof body.backupDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.backupDate)) throw Object.assign(new Error('Choose a valid automatic backup date.'), { status: 400 });
      const backup = await database.prepare('SELECT payload FROM branch_backups WHERE studio_id=? AND branch_id=? AND backup_date=?').get(user.studio_id,branch.id,body.backupDate);
      if (!backup) throw Object.assign(new Error('The selected automatic backup is not available.'), { status: 404 });
      await saveBranchState(user.studio_id,branch.id, JSON.parse(backup.payload),user);
      return json(response, 200, { ok: true, restoredAt: new Date().toISOString(), backupDate: body.backupDate });
    }
    if (request.method === 'GET' && pathname === '/api/state') {
      const branch=await resolveBranch(user,url.searchParams);
      return json(response,200,{state:await loadBranchState(user.studio_id,branch.id),branchId:branch.id});
    }
    if (request.method === 'PUT' && pathname === '/api/state') {
      const branch=await resolveBranch(user,url.searchParams);
      const body = await readBody(request);
      await saveBranchState(user.studio_id,branch.id,body.state,user,{enqueueNewBills:true});
      return json(response, 200, { ok: true, savedAt: new Date().toISOString() });
    }
    if (request.method === 'POST' && pathname === '/api/restore') {
      if(user.role!=='Owner')return json(response,403,{error:'Only the owner can restore studio data.'});
      const branch=await resolveBranch(user,url.searchParams);
      const body = await readBody(request);
      await saveBranchState(user.studio_id,branch.id,body.state,user);
      return json(response, 200, { ok: true, restoredAt: new Date().toISOString() });
    }
    return json(response, 404, { error: 'API route not found.' });
    });
  } catch (error) {
    console.error('Request failed:', error);
    json(response, error.status || 500, { error: error.status ? error.message : 'Something went wrong while processing this request.' });
  }
}

await bootstrapPlatformAdmin();
const server = createServer((request, response) => void handle(request, response));
server.listen(port, host, () => {
  console.log(`Beau-Sense Parlour Workspace listening at http://${host}:${port}`);
  console.log(`Database: ${platformDatabaseConfig.database} on ${platformDatabaseConfig.host}`);
});
let whatsappAutomationRunning=false;
const whatsappAutomationTimer=setInterval(()=>{
  if(whatsappAutomationRunning)return;
  whatsappAutomationRunning=true;
  void runWhatsAppAutomation().catch((error)=>console.error('WhatsApp automation scan failed.',error)).finally(()=>{whatsappAutomationRunning=false;});
},60_000);
whatsappAutomationTimer.unref();
setTimeout(()=>{
  if(whatsappAutomationRunning)return;
  whatsappAutomationRunning=true;
  void runWhatsAppAutomation().catch((error)=>console.error('WhatsApp automation scan failed.',error)).finally(()=>{whatsappAutomationRunning=false;});
},5_000).unref();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      const tenantConnections=await Promise.all([...tenantDatabases.values()]);
      await Promise.all([platformDatabase.close(),...tenantConnections.filter((tenantDatabase)=>tenantDatabase!==platformDatabase).map((tenantDatabase)=>tenantDatabase.close())]);
      process.exit(0);
    });
  });
}
