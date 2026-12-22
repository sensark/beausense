import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');

function staffHarness(results=[true]) {
  const forms=[],errors=[],fields=[];
  let attempts=0,closed=0;
  const state={staff:[],roles:[],appointments:[],bills:[],attendance:[],leaves:[],salaries:[],reminders:[],customers:[]};
  const button={};
  const customRole={value:''};
  const addButton={addEventListener:(_event,handler)=>{addButton.click=handler;}};
  const roleSelect={
    options:[],
    get selectedOptions(){return this.options.filter((option)=>option.selected);},
    append(option){this.options.push(option);},
    dispatchEvent:()=>{}
  };
  const form={
    querySelector:(selector)=>{
      if(selector==='[name="roles"]')return roleSelect;
      if(selector==='[name="customRole"]')return customRole;
      if(selector==='[data-add-specialization]')return addButton;
      if(selector==='#formError')return null;
      return button;
    },
    querySelectorAll:()=>[]
  };
  const context=vm.createContext({
    state,esc:String,dateISO:()=> '2026-11-28',
    teamMemberRoles:(member)=>member?.roles||[],
    field:(label,name,type,options,value,required)=>{fields.push({name,required});return '';},
    modalForm:(...args)=>{
      forms.push(args);
      const markup=args[2].match(/<select id="form-roles"[^>]*>(.*?)<\/select>/)[1];
      roleSelect.options=[...markup.matchAll(/<option value="([^"]*)"([^>]*)>/g)].map((match)=>({value:match[1],selected:match[2].includes('selected')}));
      customRole.value='';
    },
    document:{querySelector:()=>form,createElement:()=>({})},
    Event:class {},refreshSearchableSelect:()=>{},
    persistConfirmed:async()=>results[attempts++],
    logActivity:()=>{},render:()=>{},closeModal:()=>{closed++;},
    showFormError:(message)=>errors.push(message)
  });
  const helperStart=source.indexOf('function confirmedModalSave(');
  const helperEnd=source.indexOf('function openAppointmentForm(',helperStart);
  const staffStart=source.indexOf('function openStaffForm(');
  const staffEnd=source.indexOf('function openAttendanceForm(',staffStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart&&staffStart>=0&&staffEnd>staffStart);
  vm.runInContext(`${source.slice(helperStart,helperEnd)}\n${source.slice(staffStart,staffEnd)}`,context);
  const data=(name)=>({name,customRole:'',employeeId:'',phone:'9876543210',email:'',commissionRate:'10',salaryMaster:'0',employmentStatus:'Active'});
  return {context,state,forms,errors,fields,form,button,customRole,addButton,roleSelect,data,getClosed:()=>closed};
}

test('new specializations are selectable immediately and available when creating or editing staff',async()=>{
  const h=staffHarness();
  h.context.openStaffForm();
  h.customRole.value='  Balayage  ';
  h.addButton.click();
  assert.ok(h.roleSelect.selectedOptions.some((option)=>option.value==='Balayage'));
  assert.equal(h.customRole.value,'');
  h.customRole.value='balayage';
  h.addButton.click();
  assert.equal(h.roleSelect.options.filter((option)=>option.value.toLowerCase()==='balayage').length,1);
  h.customRole.value='Nail design';
  h.addButton.click();
  await h.forms[0][4](h.data('Nisha'),h.form);
  assert.deepEqual(Array.from(h.state.roles,(role)=>role.name),['Balayage','Nail design']);
  assert.notEqual(h.state.roles[0].id,h.state.roles[1].id);
  assert.ok(h.state.staff[0].roles.includes('Balayage'));
  h.context.openStaffForm();
  assert.ok(h.roleSelect.options.some((option)=>option.value==='Balayage'));
  h.context.openStaffForm(h.state.staff[0]);
  assert.ok(h.roleSelect.selectedOptions.some((option)=>option.value==='Balayage'));
});

test('phone is required but employees can be saved without an email',async()=>{
  const h=staffHarness();
  h.context.openStaffForm();
  assert.equal(h.fields.find((field)=>field.name==='phone').required,true);
  assert.notEqual(h.fields.find((field)=>field.name==='email').required,true);
  await h.forms[0][4]({...h.data('Nisha'),phone:'   '},h.form);
  assert.equal(h.state.staff.length,0);
  assert.match(h.errors.at(-1),/mobile number/i);
  await h.forms[0][4](h.data('Nisha'),h.form);
  assert.equal(h.state.staff[0].phone,'9876543210');
  assert.equal(h.state.staff[0].email,'');
});

test('employees without email receive unique stable IDs and failed saves can be retried',async()=>{
  const h=staffHarness([false,true,true]);
  h.context.openStaffForm();
  await h.forms[0][4](h.data('Nisha'),h.form);
  assert.equal(h.state.staff.length,1);
  assert.match(h.state.staff[0].id,/^EMP-/);
  assert.equal(h.button.textContent,'Retry save');
  h.forms[0][6]();
  assert.equal(h.getClosed(),0);
  await h.forms[0][4]({},h.form);
  assert.equal(h.state.staff.length,1);
  const firstId=h.state.staff[0].id;
  h.context.openStaffForm();
  await h.forms[1][4](h.data('Sana'),h.form);
  assert.equal(h.state.staff.length,2);
  assert.notEqual(h.state.staff[1].id,firstId);
  assert.equal(h.state.staff[0].email,'');
  assert.equal(h.state.staff[1].email,'');
});

test('renaming an employee preserves appointment assignments and linked reminders',async()=>{
  const h=staffHarness();
  const member={id:'EMP-1',name:'Nisha',roles:['Beautician']};
  h.state.staff.push(member,{id:'EMP-2',name:'Sana'});
  h.state.appointments.push(
    {id:'A1',staff:'Nisha',service:'Haircut',time:'10:00'},
    {id:'A2',staff:'Sana',service:'Facial',time:'11:00'}
  );
  h.state.reminders.push({type:'Appointment',appointmentId:'A1',detail:'Haircut · 10:00 · Nisha'});
  h.context.openStaffForm(member);
  await h.forms[0][4](h.data('Nisha Roy'),h.form);
  assert.equal(member.id,'EMP-1');
  assert.equal(h.state.appointments[0].staff,'Nisha Roy');
  assert.equal(h.state.appointments[1].staff,'Sana');
  assert.equal(h.state.reminders[0].detail,'Haircut · 10:00 · Nisha Roy');
});
