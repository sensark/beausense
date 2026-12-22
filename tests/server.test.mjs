import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';

// Tests need a MariaDB/MySQL account allowed to create databases.
const admin = {
  host: process.env.TEST_DB_HOST || '127.0.0.1',
  port: Number(process.env.TEST_DB_PORT || 3307),
  user: process.env.TEST_DB_USER || 'root',
  password: process.env.TEST_DB_PASSWORD ?? 'rootlocal'
};

async function createTestDatabase() {
  const name = `beau_sense_test_${randomBytes(6).toString('hex')}`;
  const connection = await mysql.createConnection(admin);
  await connection.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4`);
  await connection.end();
  const tenantNames=[];
  return {
    name,
    tenantNames,
    env: { MAISON_DB_HOST: admin.host, MAISON_DB_PORT: String(admin.port), MAISON_DB_USER: admin.user, MAISON_DB_PASSWORD: admin.password, MAISON_DB_NAME: name, MAISON_CREDENTIALS_KEY:'0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' },
    async createTenantDatabase() {
      const tenantName=`${name}_t_${randomBytes(4).toString('hex')}`;
      const tenantConnection=await mysql.createConnection(admin);
      await tenantConnection.query(`CREATE DATABASE \`${tenantName}\` CHARACTER SET utf8mb4`);
      await tenantConnection.end();
      tenantNames.push(tenantName);
      return {tenantDatabaseName:tenantName,tenantDatabaseUser:admin.user,tenantDatabasePassword:admin.password};
    }
  };
}

async function dropTestDatabase(database) {
  const connection = await mysql.createConnection(admin);
  try{
    for(const name of [...database.tenantNames,database.name])await connection.query(`DROP DATABASE IF EXISTS \`${name}\``);
  }finally{await connection.end();}
}

function fetchWithHost(base, host, route, options={}) {
  const url=new URL(route,base);
  return new Promise((resolve,reject)=>{
    const request=httpRequest(url,{method:options.method||'GET',headers:{...(options.headers||{}),Host:host}},(response)=>{
      const chunks=[];
      response.on('data',(chunk)=>chunks.push(chunk));
      response.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:response.statusCode,headers:response.headers})));
    });
    request.on('error',reject);
    if(options.body!==undefined)request.write(options.body);
    request.end();
  });
}

async function onboardParlour(base, tenantHost, platformEmail, platformPassword, parlour, testDatabase) {
  const tenantDatabase=await testDatabase.createTenantDatabase();
  const setup=await fetch(`${base}/api/platform/setup`,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:platformEmail,password:platformPassword})
  });
  assert.equal(setup.status,201);
  const platformCookie=setup.headers.get('set-cookie').split(';')[0];
  const created=await fetch(`${base}/api/admin/parlours`,{
    method:'POST',
    headers:{Cookie:platformCookie,'Content-Type':'application/json'},
    body:JSON.stringify({...tenantDatabase,...parlour,modules:['crm','appointments','billing','services','inventory','finance','team','engagement','reports']})
  });
  assert.equal(created.status,201,await created.clone().text());
  const ownerLogin=await fetchWithHost(base,tenantHost,'/api/login',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:parlour.ownerEmail,password:parlour.ownerPassword})
  });
  assert.equal(ownerLogin.status,200,await ownerLogin.clone().text());
  const ownerCookie=ownerLogin.headers.get('set-cookie').split(';')[0];
  return {
    ownerCookie,
    tenantDatabase,
    request:(route,options={},cookie=ownerCookie)=>fetchWithHost(base,tenantHost,route,{
      ...options,
      headers:{...(options.headers||{}),Cookie:cookie}
    })
  };
}

test('server sets up owner, protects studio data, persists records and logs out', async (t) => {
  const testDatabase = await createTestDatabase();
  const port = 48000 + Math.floor(Math.random() * 10000);
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ...testDatabase.env },
    stdio: 'ignore'
  });

  await t.test('branches isolate operations, share customers, enforce access and transfer stock transactionally', async (t) => {
    const testDatabase = await createTestDatabase();
    const port = 48000 + Math.floor(Math.random() * 10000);
    const server = spawn(process.execPath, ['server.mjs'], {
      cwd: process.cwd(),
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), ...testDatabase.env },
      stdio: 'ignore'
    });
    t.after(async () => {
      server.kill();
      await once(server, 'exit').catch(() => {});
      await dropTestDatabase(testDatabase);
    });

    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      try {
        if ((await fetch(`${base}/api/setup-state`)).ok) { ready = true; break; }
      } catch {}
      await delay(100);
    }
    assert.equal(ready, true, 'branch server should start');
    const tenant=await onboardParlour(base,`branch-studio.localhost:${port}`,'admin@branches.test','a-secure-platform-password',{
      name:'Branch Studio',slug:'branch-studio',ownerEmail:'owner@branches.test',ownerPassword:'a-secure-branch-password'
    },testDatabase);
    const request=tenant.request;
    const month = new Date().toISOString().slice(0, 7);
    const commonCustomer = { id: 'C-SHARED', name: 'Shared Client', phone: '1234567890' };
    const mainState = {
      customers: [commonCustomer],
      appointments: [{ id: 'APT-MAIN', customer: commonCustomer.name, staff: 'Nisha', date: `${month}-10`, status: 'Booked' }],
      staff: [{ name: 'Nisha', email: '' }, { name: 'Sana', email: '' }, { id: 'EMP-3', name: 'Leela', email: '' }],
      services: [{ id: 'S-1', name: 'Cut', category: 'Hair', medium: 120, active: true }],
      products: [{
        id: 'P-1', name: 'Hair oil', stock: 10, minimum: 1, cost: 8,
        batches: [{ id: 'B-1', batch: 'A', remaining: 5, cost: 7, expiry: `${month}-20` }, { id: 'B-2', batch: 'B', remaining: 5, cost: 8, expiry: `${month}-30` }]
      }],
      bills: [{ id: 'BILL-MAIN', date: `${month}-01`, total: 120, refunded: 0, customer: commonCustomer.name, lineItems: [{ type: 'Service', name: 'Cut', quantity: 1 }] }],
      expenses: [{ id: 'EXP-MAIN', date: `${month}-02`, amount: 25 }],
      settings: { name: 'Branch Studio', branch: '', phone: '', manager: '', openingHours: '', gstNumber: '' }
    };
    assert.equal((await request('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: mainState }) })).status, 200);
    const branchResponse = await request('/api/branches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Riverside', address: 'River Road' }) });
    assert.equal(branchResponse.status, 201);
    const branchId = (await branchResponse.json()).branch.id;
    const destinationState = {
      customers: [commonCustomer],
      appointments: [{ id: 'APT-DEST', customer: commonCustomer.name, date: `${month}-11`, status: 'Booked' }],
      products: [{ id: 'P-1', name: 'Hair oil', stock: 3, minimum: 1, cost: 8, batches: [{ id: 'B-DST', batch: 'Dest', remaining: 3, cost: 8, expiry: `${month}-25` }] }],
      settings: { name: 'Riverside', branch: 'River Road', phone: '', manager: '', openingHours: '', gstNumber: '' }
    };
    assert.equal((await request(`/api/state?branchId=${branchId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: destinationState }) })).status, 200);
    const destinationLoaded = (await (await request(`/api/state?branchId=${branchId}`)).json()).state;
    assert.deepEqual(destinationLoaded.customers, [commonCustomer]);
    assert.deepEqual(destinationLoaded.appointments, destinationState.appointments);
    assert.equal(destinationLoaded.services[0].id, 'S-1');
    const mainLoaded = (await (await request('/api/state?branchId=main')).json()).state;
    assert.deepEqual(mainLoaded.appointments, mainState.appointments);
    assert.deepEqual(mainLoaded.staff.map((member)=>member.name).sort(), ['Leela','Nisha','Sana']);
    assert.equal(mainLoaded.products[0].stock, 10);

    assert.equal((await request('/api/branches/pricing', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'branch-specific' }) })).status, 200);
    const branchSpecificState=(await (await request(`/api/state?branchId=${branchId}`)).json()).state;
    assert.equal(branchSpecificState.services[0].medium,120);
    branchSpecificState.services[0].medium = 180;
    assert.equal((await request(`/api/state?branchId=${branchId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: branchSpecificState }) })).status, 200);
    assert.equal((await (await request('/api/state?branchId=main')).json()).state.services[0].medium, 120);
    assert.equal((await (await request(`/api/state?branchId=${branchId}`)).json()).state.services[0].medium, 180);
    assert.equal((await request('/api/branches/pricing', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'same' }) })).status, 200);
    assert.equal((await (await request(`/api/state?branchId=${branchId}`)).json()).state.services[0].medium, 120);

    const transfer = await request('/api/transfers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceBranchId: 'main', destinationBranchId: branchId, productId: 'P-1', quantity: 6, date: `${month}-12` }) });
    assert.equal(transfer.status, 201);
    const sourceAfter = (await (await request('/api/state?branchId=main')).json()).state;
    const destinationAfter = (await (await request(`/api/state?branchId=${branchId}`)).json()).state;
    assert.equal(sourceAfter.products[0].stock, 4);
    assert.deepEqual(sourceAfter.products[0].batches.map((batch) => batch.remaining), [0, 4]);
    assert.equal(destinationAfter.products[0].stock, 9);
    assert.equal(destinationAfter.products[0].batches.reduce((sum, batch) => sum + batch.remaining, 0), 9);
    assert.equal(sourceAfter.stockMovements[0].movement, 'Branch transfer out');
    assert.equal(destinationAfter.stockMovements[0].movement, 'Branch transfer in');

    const rejectedTransfer = await request('/api/transfers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceBranchId: 'main', destinationBranchId: branchId, productId: 'P-1', quantity: 99 }) });
    assert.equal(rejectedTransfer.status, 400);
    const invalidDateTransfer = await request('/api/transfers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceBranchId: 'main', destinationBranchId: branchId, productId: 'P-1', quantity: 1, date: '2026-99-99' }) });
    assert.equal(invalidDateTransfer.status, 400);
    assert.equal((await (await request('/api/state?branchId=main')).json()).state.products[0].stock, 4);

    const managerCreate = await request('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'manager@branches.test', password: 'a-secure-manager-password', role: 'Manager', branchIds: ['main'] }) });
    assert.equal(managerCreate.status, 201);
    const managerId = (await managerCreate.json()).user.id;
    const managerLogin = await fetchWithHost(base,`branch-studio.localhost:${port}`,'/api/login',{ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'manager@branches.test', password: 'a-secure-manager-password' }) });
    const managerCookie = managerLogin.headers.get('set-cookie').split(';')[0];
    assert.equal((await request(`/api/state?branchId=${branchId}`, {}, managerCookie)).status, 403);
    assert.equal((await request('/api/branches/summary', {}, managerCookie)).status, 403);
    const phoneAccount=await request('/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:'+91 98765 43210',password:'a-secure-phone-password',role:'Receptionist',branchIds:['main']})});
    assert.equal(phoneAccount.status,201,await phoneAccount.clone().text());
    const phoneLogin=await fetchWithHost(base,`branch-studio.localhost:${port}`,'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:'+91 (98765) 43210',password:'a-secure-phone-password'})});
    assert.equal(phoneLogin.status,200,await phoneLogin.clone().text());
    const updateManager = await request(`/api/users/${managerId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'Manager', branchIds: [branchId] }) });
    assert.equal(updateManager.status, 200);
    assert.equal((await request(`/api/state?branchId=${branchId}`, {}, managerCookie)).status, 200);

    const summary = await (await request(`/api/branches/summary?month=${month}`)).json();
    assert.equal(summary.totals.sales, 120);
    assert.equal(summary.totals.expenses, 25);
    assert.equal(summary.totals.customers, 1);
    assert.equal(summary.branches.length, 2);
  });
  t.after(async () => {
    server.kill();
    await once(server, 'exit').catch(() => {});
    await dropTestDatabase(testDatabase);
  });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/setup-state`);
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(100);
  }
  assert.equal(ready, true, 'server should start');
  assert.deepEqual(await (await fetch(`${base}/api/setup-state`)).json(), { needsSetup: true });
  assert.equal((await fetch(`${base}/api/state`)).status, 401);

  const tenantHost=`test-studio.localhost:${port}`;
  const tenant=await onboardParlour(base,tenantHost,'admin@example.test','a-secure-platform-password',{
    name:'Test Studio',slug:'test-studio',ownerEmail:'owner@example.test',ownerPassword:'a-secure-test-password'
  },testDatabase);
  const cookie=tenant.ownerCookie;
  const tenantRequest=(route,options={})=>fetchWithHost(base,tenantHost,route,{
    ...options,
    headers:{...(options.headers||{})}
  });
  assert.equal((await tenantRequest('/api/setup',{method:'POST'})).status,410);
  assert.equal((await tenantRequest('/api/state')).status,401);
  const whatsappPath='/api/whatsapp/config';
  const whatsappHeaders={Cookie:cookie,'Content-Type':'application/json'};
  const incompleteWhatsApp=await tenantRequest(whatsappPath,{
    method:'PUT',headers:whatsappHeaders,
    body:JSON.stringify({phoneNumberId:'123456789012345',accessToken:'test-cloud-api-token',automation:{appointmentsEnabled:true,appointmentLeadHours:24}})
  });
  assert.equal(incompleteWhatsApp.status,400,'automatic sends require an approved template name');
  const whatsappSave=await tenantRequest(whatsappPath,{
    method:'PUT',headers:whatsappHeaders,
    body:JSON.stringify({
      phoneNumberId:'123456789012345',
      accessToken:'test-cloud-api-token',
      automation:{
        appointmentsEnabled:true,appointmentLeadHours:24,
        birthdayEnabled:false,anniversaryEnabled:false,billEnabled:false,
        greetingTime:'09:00',timeZone:'Asia/Kolkata',
        templates:{appointment:{name:'appointment_reminder',languageCode:'en_US'}}
      }
    })
  });
  assert.equal(whatsappSave.status,200,await whatsappSave.clone().text());
  const whatsappResult=await whatsappSave.json();
  assert.equal(whatsappResult.configured,true);
  assert.equal(Object.hasOwn(whatsappResult,'accessToken'),false);
  const whatsappRead=await tenantRequest(whatsappPath,{headers:{Cookie:cookie}});
  assert.equal(whatsappRead.status,200);
  assert.equal(Object.hasOwn(await whatsappRead.json(),'accessToken'),false);
  const whatsappTenantConnection=await mysql.createConnection({...admin,database:tenant.tenantDatabase.tenantDatabaseName});
  try{
    const [storedWhatsApp]=await whatsappTenantConnection.query('SELECT access_token_enc FROM whatsapp_config');
    assert.notEqual(storedWhatsApp[0].access_token_enc,'test-cloud-api-token','Meta access tokens are encrypted at rest');
    assert.ok(!storedWhatsApp[0].access_token_enc.includes('test-cloud-api-token'));
  }finally{await whatsappTenantConnection.end();}

  const state = { customers: [{ id: 'C-1', name: 'Test Client', phone: '12345' }], settings: { name: 'Test Studio', branch: '', phone: '', manager: '', openingHours: '', gstNumber: '' } };
  const save = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state }) });
  assert.equal(save.status, 200);
  const backups = await tenantRequest('/api/backups', { headers: { Cookie: cookie } });
  assert.equal(backups.status, 200);
  const backupDate = (await backups.json()).backups[0].date;
  const loaded = await tenantRequest('/api/state', { headers: { Cookie: cookie } });
  assert.deepEqual((await loaded.json()).state, state);
  const platformConnection=await mysql.createConnection({...admin,database:testDatabase.name});
  try{
    const [platformTables]=await platformConnection.query("SHOW TABLES LIKE 'branch_records'");
    const [storedCredentials]=await platformConnection.query('SELECT tenant_db_password_enc FROM studios WHERE slug=?',['test-studio']);
    assert.equal(platformTables.length,0,'tenant operational tables do not live in the platform database');
    assert.notEqual(storedCredentials[0].tenant_db_password_enc,testDatabase.env.MAISON_DB_PASSWORD,'tenant database passwords are encrypted at rest');
  }finally{await platformConnection.end();}
  const tenantConnection=await mysql.createConnection({...admin,database:tenant.tenantDatabase.tenantDatabaseName});
  try{
    const [tenantTables]=await tenantConnection.query("SHOW TABLES LIKE 'branch_records'");
    const [tenantRows]=await tenantConnection.query('SELECT COUNT(*) AS count FROM branch_records');
    assert.equal(tenantTables.length,1);
    assert.ok(tenantRows[0].count>0,'operational records are persisted in the parlour database');
  }finally{await tenantConnection.end();}

  const restoredState = { customers: [{ id: 'C-2', name: 'Restored Client', phone: '67890' }], attendance: [{ id: 'A-1', staff: 'Stylist', date: '2026-01-01', status: 'Present' }], settings: { name: 'Test Studio', branch: '', phone: '', manager: '', openingHours: '', gstNumber: '' } };
  const restore = await tenantRequest('/api/restore', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: restoredState }) });
  assert.equal(restore.status, 200);
  const restoredSharedState = { ...restoredState, customers: [...state.customers, ...restoredState.customers] };
  assert.deepEqual((await (await tenantRequest('/api/state', { headers: { Cookie: cookie } })).json()).state, restoredSharedState);

  const automaticRestore = await tenantRequest('/api/restore-backup', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ backupDate }) });
  assert.equal(automaticRestore.status, 200);
  assert.deepEqual((await (await tenantRequest('/api/state', { headers: { Cookie: cookie } })).json()).state, restoredSharedState);

  const invalidSave = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: { unknownCollection: [] } }) });
  assert.equal(invalidSave.status, 400);
  assert.deepEqual((await (await tenantRequest('/api/state', { headers: { Cookie: cookie } })).json()).state, restoredSharedState);

  const createManager = await tenantRequest('/api/users', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'manager@example.test', password: 'a-manager-test-password', role: 'Manager' })
  });
  assert.equal(createManager.status, 201);
  const managerId = (await createManager.json()).user.id;
  const managerLogin = await tenantRequest('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'manager@example.test', password: 'a-manager-test-password' })
  });
  assert.equal(managerLogin.status, 200);
  const managerCookie = managerLogin.headers.get('set-cookie').split(';')[0];
  assert.equal((await tenantRequest('/api/users', { headers: { Cookie: managerCookie } })).status, 403);
  const managerState = { ...restoredState, customers: [...restoredState.customers, { id: 'C-3', name: 'Manager Client', phone: '24680' }] };
  const managerSave = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: managerCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: managerState }) });
  assert.equal(managerSave.status, 200);
  const blockedSettings = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: managerCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: { ...managerState, settings: { name: 'Unauthorized change' } } }) });
  assert.equal(blockedSettings.status, 403);

  const createReceptionist = await tenantRequest('/api/users', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'desk@example.test', password: 'a-reception-test-password', role: 'Receptionist' })
  });
  assert.equal(createReceptionist.status, 201);
  const receptionistLogin = await tenantRequest('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'desk@example.test', password: 'a-reception-test-password' })
  });
  assert.equal(receptionistLogin.status, 200);
  const receptionistCookie = receptionistLogin.headers.get('set-cookie').split(';')[0];
  const receptionistState = { ...managerState, customers: [...managerState.customers, { id: 'C-4', name: 'Reception Client', phone: '13579' }] };
  const receptionistSave = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: receptionistCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: receptionistState }) });
  assert.equal(receptionistSave.status, 200);
  const restrictedState = { ...receptionistState, services: [{ id: 'S-1', name: 'Unauthorized service' }] };
  const blockedServiceEdit = await tenantRequest('/api/state', { method: 'PUT', headers: { Cookie: receptionistCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: restrictedState }) });
  assert.equal(blockedServiceEdit.status, 403);
  const removeManager = await tenantRequest(`/api/users/${managerId}`, { method: 'DELETE', headers: { Cookie: cookie } });
  assert.equal(removeManager.status, 200);
  assert.equal((await tenantRequest('/api/session', { headers: { Cookie: managerCookie } })).status, 401);

  const login = await tenantRequest('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'owner@example.test', password: 'wrong-password' })
  });
  assert.equal(login.status, 401);
  await tenantRequest('/api/logout', { method: 'POST', headers: { Cookie: cookie } });
  assert.equal((await tenantRequest('/api/state', { headers: { Cookie: cookie } })).status, 401);

  const platformLogin=await fetch(`${base}/api/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'admin@example.test',password:'a-secure-platform-password'})});
  assert.equal(platformLogin.status,200);
  const platformCookie=platformLogin.headers.get('set-cookie').split(';')[0];
  const platformRequest=(route,options={})=>fetch(`${base}${route}`,{...options,headers:{Cookie:platformCookie,...(options.headers||{})}});
  const invalidLogo=await platformRequest('/api/admin/parlours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Other Studio',slug:'other-studio',ownerEmail:'other@example.test',ownerPassword:'a-secure-other-password',modules:['crm'],logoData:'data:image/svg+xml;base64,AA=='})});
  assert.equal(invalidLogo.status,400);
  const invalidDatabase=await platformRequest('/api/admin/parlours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Other Studio',slug:'other-studio',ownerEmail:'other@example.test',ownerPassword:'a-secure-other-password',tenantDatabaseName:'missing_database',tenantDatabaseUser:'missing_user',tenantDatabasePassword:'not-a-real-password',modules:['crm'],logoData:'data:image/png;base64,AA=='})});
  assert.equal(invalidDatabase.status,400,'onboarding rejects inaccessible tenant database credentials');
  const otherTenantDatabase=await testDatabase.createTenantDatabase();
  const secondParlour=await platformRequest('/api/admin/parlours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...otherTenantDatabase,name:'Other Studio',slug:'other-studio',ownerEmail:'other@example.test',ownerPassword:'a-secure-other-password',modules:['crm','appointments','billing','services','inventory','finance','team','engagement','reports'],logoData:'data:image/png;base64,AA=='})});
  assert.equal(secondParlour.status,201);
  const secondParlourId=(await secondParlour.json()).parlour.id;
  const reusedTenantDatabase=await platformRequest('/api/admin/parlours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...otherTenantDatabase,name:'Third Studio',slug:'third-studio',ownerEmail:'third@example.test',ownerPassword:'a-secure-third-password',modules:['crm'],logoData:'data:image/png;base64,AA=='})});
  assert.equal(reusedTenantDatabase.status,409,'one operational database cannot be assigned to multiple parlours');
  const otherHost=`other-studio.localhost:${port}`;
  const otherLogin=await fetchWithHost(base,otherHost,'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'other@example.test',password:'a-secure-other-password'})});
  assert.equal(otherLogin.status,200);
  const otherCookie=otherLogin.headers.get('set-cookie').split(';')[0];
  const otherRequest=(route,options={})=>fetchWithHost(base,otherHost,route,options);
  const currentMonth=new Date().toISOString().slice(0,7);
  const otherState={customers:[{id:'OTHER-C1',name:'Other Client'}],appointments:[{id:'OTHER-A1',customer:'Other Client',date:`${currentMonth}-10`}],bills:[{id:'OTHER-B1',date:`${currentMonth}-10`,total:200,customer:'Other Client'}],expenses:[{id:'OTHER-E1',date:`${currentMonth}-10`,amount:50}],products:[{id:'OTHER-P1',name:'Hidden product',stock:0,minimum:1}],settings:{name:'Other Studio'}};
  assert.equal((await otherRequest('/api/state',{method:'PUT',headers:{Cookie:otherCookie,'Content-Type':'application/json'},body:JSON.stringify({state:otherState})})).status,200);
  assert.equal((await platformRequest(`/api/admin/parlours/${secondParlourId}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({modules:['crm','reports']})})).status,200);
  const crmOnlyState=(await (await otherRequest('/api/state',{headers:{Cookie:otherCookie}})).json()).state;
  assert.deepEqual(crmOnlyState.customers,otherState.customers);
  assert.equal(Object.hasOwn(crmOnlyState,'appointments'),false);
  assert.equal((await otherRequest('/api/state',{method:'PUT',headers:{Cookie:otherCookie,'Content-Type':'application/json'},body:JSON.stringify({state:{...crmOnlyState,appointments:[{id:'CROSS-1'}]}})})).status,403);
  const filteredSummary=(await (await otherRequest(`/api/branches/summary?month=${currentMonth}`,{headers:{Cookie:otherCookie}})).json()).totals;
  assert.deepEqual(filteredSummary,{sales:0,expenses:0,customers:1,appointments:0,lowStock:0,bestBranch:'Other Studio'});
  assert.equal((await platformRequest(`/api/admin/parlours/${secondParlourId}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({modules:['crm','appointments','billing','services','inventory','finance','team','engagement','reports']})})).status,200);
  assert.deepEqual((await (await otherRequest('/api/state',{headers:{Cookie:otherCookie}})).json()).state.appointments,otherState.appointments,'disabled module records are preserved');
  assert.equal((await otherRequest('/api/session',{headers:{Cookie:receptionistCookie}})).status,403,'sessions cannot cross parlour subdomains');
  assert.equal((await platformRequest(`/api/admin/parlours/${secondParlourId}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'suspended'})})).status,200);
  assert.equal((await fetchWithHost(base,otherHost,'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'other@example.test',password:'a-secure-other-password'})})).status,403);
  assert.equal((await otherRequest('/api/session',{headers:{Cookie:otherCookie}})).status,403,'suspended parlours invalidate active sessions');
});

test('bootstraps the platform administrator from environment credentials', async (t) => {
  const testDatabase=await createTestDatabase();
  const port=48000+Math.floor(Math.random()*10000);
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:process.cwd(),
    env:{...process.env,HOST:'127.0.0.1',PORT:String(port),...testDatabase.env,SUPER_ADMIN_EMAIL:'bootstrap@example.test',SUPER_ADMIN_PASSWORD:'a-secure-bootstrap-password'},
    stdio:'ignore'
  });
  t.after(async()=>{
    server.kill();
    await once(server,'exit').catch(()=>{});
    await dropTestDatabase(testDatabase);
  });
  const base=`http://127.0.0.1:${port}`;
  let contextResponse;
  for(let attempt=0;attempt<50;attempt+=1){
    try{
      contextResponse=await fetch(`${base}/api/context`);
      break;
    }catch{await delay(100);}
  }
  assert.ok(contextResponse?.ok,'bootstrapped platform server should become ready');
  assert.deepEqual(await contextResponse.json(),{kind:'admin',needsSetup:false,setupKeyRequired:false,modules:[
    {key:'crm',label:'Customer CRM'},{key:'appointments',label:'Appointments'},{key:'billing',label:'Billing'},
    {key:'services',label:'Services & pricing'},{key:'inventory',label:'Inventory & suppliers'},
    {key:'finance',label:'Expenses & cash'},{key:'team',label:'Team & payroll'},
    {key:'engagement',label:'Memberships & offers'},{key:'reports',label:'Reports'}
  ]});
  const login=await fetch(`${base}/api/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'bootstrap@example.test',password:'a-secure-bootstrap-password'})});
  assert.equal(login.status,200);
  assert.equal((await login.json()).user.role,'SuperAdmin');
});

test('shared local databases are rejected in production', async () => {
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:process.cwd(),
    env:{...process.env,NODE_ENV:'production',MAISON_LOCAL_SHARED_DB:'1'},
    stdio:['ignore','ignore','pipe']
  });
  let errorOutput='';
  server.stderr.setEncoding('utf8');
  server.stderr.on('data',(chunk)=>{errorOutput+=chunk;});
  const [code]=await once(server,'exit');
  assert.notEqual(code,0);
  assert.match(errorOutput,/MAISON_LOCAL_SHARED_DB cannot be used in production/);
});

test('shared local databases reject non-loopback hosts', async () => {
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:process.cwd(),
    env:{...process.env,NODE_ENV:'development',HOST:'0.0.0.0',MAISON_LOCAL_SHARED_DB:'1'},
    stdio:['ignore','ignore','pipe']
  });
  let errorOutput='';
  server.stderr.setEncoding('utf8');
  server.stderr.on('data',(chunk)=>{errorOutput+=chunk;});
  const [code]=await once(server,'exit');
  assert.notEqual(code,0);
  assert.match(errorOutput,/MAISON_LOCAL_SHARED_DB requires a loopback HOST/);
});

test('local shared database keeps parlour data separate', async (t) => {
  const testDatabase=await createTestDatabase();
  const port=48000+Math.floor(Math.random()*10000);
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:process.cwd(),
    env:{...process.env,...testDatabase.env,HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'development',MAISON_LOCAL_SHARED_DB:'1',MAISON_CREDENTIALS_KEY:''},
    stdio:'ignore'
  });
  t.after(async()=>{
    if(server.exitCode===null){server.kill();await once(server,'exit');}
    await dropTestDatabase(testDatabase);
  });
  const base=`http://127.0.0.1:${port}`;
  let ready=false;
  for(let attempt=0;attempt<200;attempt+=1){
    try{if((await fetch(`${base}/api/context`)).ok){ready=true;break;}}catch{}
    await delay(100);
  }
  assert.ok(ready,'shared database server should start without a credentials key');
  const setup=await fetch(`${base}/api/platform/setup`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:'shared-admin@example.test',password:'a-secure-platform-password'})
  });
  assert.equal(setup.status,201);
  const adminCookie=setup.headers.get('set-cookie').split(';')[0];
  const moduleResponse=await fetch(`${base}/api/admin/modules`,{headers:{Cookie:adminCookie}});
  assert.equal((await moduleResponse.json()).localSharedDatabase,true);
  const cookies=[];
  for(const slug of ['shared-one','shared-two']){
    const email=`${slug}@example.test`;
    const created=await fetch(`${base}/api/admin/parlours`,{
      method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},
      body:JSON.stringify({name:slug,slug,ownerEmail:email,ownerPassword:'a-secure-owner-password',modules:['crm','engagement']})
    });
    assert.equal(created.status,201,await created.clone().text());
    const login=await fetchWithHost(base,`${slug}.localhost:${port}`,'/api/login',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email,password:'a-secure-owner-password'})
    });
    assert.equal(login.status,200);
    cookies.push(login.headers.get('set-cookie').split(';')[0]);
  }
  const oneHost=`shared-one.localhost:${port}`;
  const twoHost=`shared-two.localhost:${port}`;
  const state={customers:[{id:'SHARED-C1',name:'First customer'}],offerContacts:[{id:'OFC-1',offerName:'Spring offer',customerId:'SHARED-C1',date:'2026-03-01',status:'Prepared'}],settings:{name:'shared-one'}};
  const save=await fetchWithHost(base,oneHost,'/api/state',{
    method:'PUT',headers:{Cookie:cookies[0],'Content-Type':'application/json'},body:JSON.stringify({state})
  });
  assert.equal(save.status,200,await save.clone().text());
  const first=await fetchWithHost(base,oneHost,'/api/state',{headers:{Cookie:cookies[0]}});
  const second=await fetchWithHost(base,twoHost,'/api/state',{headers:{Cookie:cookies[1]}});
  const firstState=(await first.json()).state;
  const secondState=(await second.json()).state;
  assert.deepEqual(firstState.customers,state.customers);
  assert.deepEqual(firstState.offerContacts,state.offerContacts);
  assert.deepEqual(secondState.customers,[]);
  assert.deepEqual(secondState.offerContacts,[]);
  assert.equal((await fetchWithHost(base,twoHost,'/api/state',{headers:{Cookie:cookies[0]}})).status,403);
});
