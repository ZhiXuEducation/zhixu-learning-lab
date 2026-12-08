'use strict';
function renderWrongItems(items){
 const details=document.createElement('details'), summary=document.createElement('summary');
 summary.textContent='错题记录（'+items.length+'题）';
 details.append(summary);
 const format=value=>typeof value==='string'?value:value==null?'—':JSON.stringify(value);
 for(const question of items){
  const section=document.createElement('div');
  section.className='homework-wrong-item';
  const prompt=document.createElement('p');
  prompt.textContent=question.prompt||question.id;
  section.append(prompt);
  const options=question.options;
  const labels='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if(Array.isArray(options)&&options.length>0&&options.length<=labels.length&&options.every(option=>typeof option==='string')){
   const selectedIndices=value=>(Array.isArray(value)?value:[value]).map(choice=>{
    const byText=options.indexOf(choice);
    if(byText>=0)return byText;
    return /^(0|[1-9][0-9]*)$/.test(String(choice))?Number(choice):-1;
   }).filter(i=>i>=0&&i<options.length);
   const selected=selectedIndices(question.answer),expected=selectedIndices(question.expected);
   const list=document.createElement('ul');
   for(const [i,option] of options.entries()){
    const li=document.createElement('li');
    const marks=[selected.includes(i)?'学生选择':'',expected.includes(i)?'正确答案':''].filter(Boolean);
    li.textContent=labels[i]+'．'+option+(marks.length?'（'+marks.join('、')+'）':'');
    list.append(li);
   }
   section.append(list);
   if(!selected.length||!expected.length){
    const answer=document.createElement('p');
    answer.textContent=[!selected.length?'作答：'+format(question.answer):'',!expected.length?'答案：'+format(question.expected):''].filter(Boolean).join(' · ');
    section.append(answer);
   }
  }else{
   const answer=document.createElement('p');
   answer.textContent='作答：'+format(question.answer)+' · 答案：'+format(question.expected);
   section.append(answer);
  }
  if(question.skill){
   const skill=document.createElement('small');
   skill.textContent='考点：'+question.skill;
   section.append(skill);
  }
  details.append(section);
 }
 return details;
}
const $=id=>document.getElementById(id),API='https://cogvtrcoifppwkzzhect.supabase.co';
let options=null,records=[],isAdmin=false,working=false,publishId=null,publishKey=null;

// Shared calendar arithmetic uses Singapore dates, independent of the device timezone.
function homeworkDay(v,n){const d=new Date(v+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function homeworkLocal(v){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(v));const f=t=>p.find(x=>x.type===t).value;return `${f('year')}-${f('month')}-${f('day')}T${f('hour')}:${f('minute')}`}
let publishManualDue=false;
function defaultPublishDue(){if(!publishManualDue&&$('open-date').value){$('due').value=homeworkDay($('open-date').value,6);$('due-time').value='23:59'}}
function resetPublishDates(){const now=homeworkLocal(new Date());publishManualDue=false;$('open-date').value=now.slice(0,10);$('open-time').value=now.slice(11);defaultPublishDue()}
$('open-date').onchange=defaultPublishDue;
for(const id of ['due','due-time'])for(const event of ['input','change'])$(id).addEventListener(event,()=>{publishManualDue=true});

const labels={pending:'待完成',overdue:'已逾期',completed:'已完成',late:'迟交',upcoming:'即将开放',ended:'已结束'};
function session(){try{return JSON.parse(sessionStorage.getItem('zx_session')||'null')}catch{return null}}
async function call(op,body={}){
 let s=session();if(!s)throw Error('请先返回课程页面登录。');
 if(s.type==='admin'&&s.expires_at<Date.now()/1000+60){
  const r=await fetch(API+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:'sb_publishable_WrDX6Nm1mBMmRseM9XskBA_wzZyfbS7','Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});
  if(!r.ok)throw Error('登录已过期，请返回后台重新登录。');s={...await r.json(),type:'admin'};sessionStorage.setItem('zx_session',JSON.stringify(s));
 }
 const headers={'Content-Type':'application/json'};
 if(s.type==='student')headers['x-student-token']=s.token;else headers.Authorization='Bearer '+s.access_token;
 const r=await fetch(API+'/functions/v1/zhixu-reports',{method:'POST',headers,body:JSON.stringify({op,...body})});
 const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'操作未完成，请稍后重试。'),{status:r.status});return data;
}
async function busy(fn){if(working)return;working=true;document.querySelectorAll('button,input,select').forEach(e=>e.disabled=true);try{await fn()}catch(e){$('status').textContent=e.message}finally{working=false;document.querySelectorAll('button,input,select').forEach(e=>e.disabled=false)}}
function addOption(select,value,text){const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o)}
function check(container,value,text){const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.value=value;l.append(i,document.createTextNode(text));container.append(l)}
let assignedStudentsByExercise=new Map(),assignmentHistoryReady=false;
function assignmentLabel(exerciseKey,studentIds){
 if(!assignmentHistoryReady)return '';
 const assigned=assignedStudentsByExercise.get(exerciseKey);
 if(!studentIds.length)return assigned?.size?'已布置给 '+assigned.size+' 人':'';
 const count=studentIds.filter(id=>assigned?.has(id)).length;
 if(!count)return '未布置';
 return count===studentIds.length?'已布置（'+count+'/'+studentIds.length+' 人）':'部分已布置（'+count+'/'+studentIds.length+' 人）';
}
function updateAssignmentLabels(){
 const selected=[...$('student-options').querySelectorAll('input:checked')].map(input=>input.value);
 for(const label of $('exercise-options').querySelectorAll('[data-assignment-key]')){
  const status=assignmentLabel(label.dataset.assignmentKey,selected);
  label.textContent=status?' · '+status:'';
 }
 window.dispatchEvent(new Event('zx-assignment-history'));
}
function renderOptions(){
 const course=$('course').value;$('student-options').replaceChildren();$('exercise-options').replaceChildren();
 options.students.filter(s=>course==='essay-training'||s.courses.includes(course)).forEach(s=>check($('student-options'),s.id,`${s.number}号 ${s.name}`));
 const ex=exercisesForCourse(options.exercises,course).sort((a,b)=>a.title.localeCompare(b.title,'zh-Hans',{numeric:true}));
 for(const [label,exercises] of holidayExerciseGroups(ex,course)){
  let target=$('exercise-options');
  if(label){
   const group=document.createElement('fieldset'),legend=document.createElement('legend');
   legend.textContent=label;group.append(legend);target.append(group);target=group;
  }
  for(const exercise of exercises){
   const key=JSON.stringify({asset_id:exercise.asset_id,exercise_id:exercise.exercise_id});
   check(target,key,exercise.title);
   const marker=document.createElement('small');marker.className='assignment-marker';marker.dataset.assignmentKey=key;
   target.lastElementChild.append(marker);
  }
 }
 updateAssignmentLabels();
}
function prepareReassignment(record){
 const exercise=options.exercises.find(item=>item.asset_id===record.asset_id&&item.exercise_id===record.exercise_id);
 const student=options.students.find(item=>item.id===record.student_id);
 const course=options.courses.find(item=>exercise?.courses.includes(item.id)&&(item.id==='essay-training'||student?.courses.includes(item.id)));
 if(!student||!course){$('status').textContent='该学生目前没有这套练习的权限，无法重新布置。';$('status').scrollIntoView({block:'nearest'});return;}
 $('course').value=course.id;
 renderOptions();
 for(const input of $('student-options').querySelectorAll('input'))input.checked=input.value===record.student_id;
 for(const input of $('exercise-options').querySelectorAll('input')){
  const item=JSON.parse(input.value);
  input.checked=item.asset_id===record.asset_id&&item.exercise_id===record.exercise_id;
 }
 updateAssignmentLabels();
 $('title').value='重练 · '+record.title.replace(/^重练 · /,'').slice(0,95);
 resetPublishDates();
 $('title').focus();
 $('publish-form').scrollIntoView({block:'start'});
}
const monthOf=v=>{const parts=new Intl.DateTimeFormat('en',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit'}).formatToParts(new Date(v));return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value};
const dateTime=v=>new Intl.DateTimeFormat('zh-SG',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v));
const date=v=>new Intl.DateTimeFormat('zh-SG',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
function render(){
 const sid=$('filter-student').value,filter=$('filter-status').value,view=$('filter-view').value,month=$('filter-month').value;
 const list=records.filter(r=>(!sid||r.student_id===sid)&&(!month||monthOf(r.due_at)===month)&&(view==='all'||(view==='active'?!r.closed_at&&!['upcoming','ended'].includes(r.status):view==='upcoming'?r.status==='upcoming'&&!r.closed_at:!!r.closed_at||r.status==='ended'))&&(!filter||(filter==='incomplete'?!r.submitted_at:filter==='completed'?!!r.submitted_at:r.status===filter)));
 const completed=list.filter(r=>r.submitted_at).length,overdue=list.filter(r=>r.status==='overdue').length,late=list.filter(r=>r.status==='late').length;
 $('summary').textContent=`当前显示 ${list.length} 项：已完成 ${completed}，未完成 ${list.length-completed}（逾期 ${overdue}），迟交 ${late}。`;
 list.sort((a,b)=>Date.parse(a.status==='upcoming'?a.opens_at:a.due_at)-Date.parse(b.status==='upcoming'?b.opens_at:b.due_at));
 $('rows').replaceChildren();for(const r of list){const tr=document.createElement('tr');
 for(const t of [...(isAdmin?[r.student_name]:[]),r.title+'／'+r.exercise_title,(r.opens_at?'开放 '+dateTime(r.opens_at)+'／截止 ':'')+dateTime(r.due_at),(r.closed_at?'已结束 · '+(r.submitted_at?labels[r.status]:'未交'):labels[r.status])+(r.submitted_at?' · '+dateTime(r.submitted_at)+(r.total?' · '+r.correct+'/'+r.total+'题正确':''):'')]){const td=document.createElement('td');td.textContent=t;tr.append(td)}
 const action=document.createElement('td');
 if(isAdmin){if(options?.schedule_enabled!==false&&r.opens_at&&!r.closed_at&&Date.parse(r.server_at)<=Date.parse(r.due_at)){const edit=document.createElement('button');edit.type='button';edit.textContent='修改日期';edit.onclick=()=>window.zxEditSchedule?.(r);action.append(edit)}if(!r.closed_at){const end=document.createElement('button');end.type='button';end.textContent='结束整份功课';end.onclick=()=>{if(confirm('结束“'+r.title+'”？所有获分配学生将不再需要补交，已交和未交记录均保留。'))busy(async()=>{await call('homework-close',{batch_id:r.batch_id});await reload();$('status').textContent='功课已结束，记录已保留在历史功课中。'})};action.append(end);const one=document.createElement('button');one.type='button';one.textContent='结束该学生功课';one.onclick=()=>{if(confirm('结束'+r.student_name+'的这份功课？仅这名学生不再补交，已交及未交记录均保留。'))busy(async()=>{await call('homework-close-student',{batch_id:r.batch_id,student_id:r.student_id});await reload();$('status').textContent='已结束该学生功课；记录保留，其他学生不受影响。'})};action.prepend(one)}const b=document.createElement('button');b.textContent='撤销整份功课';b.type='button';b.onclick=()=>{if(confirm('撤销“'+r.title+'”？这份功课将从所有获分配学生的列表及新统计中移除，答题记录保留。'))busy(async()=>{await call('homework-cancel',{batch_id:r.batch_id});await reload();$('status').textContent='功课已撤销。'})};action.append(b)}
 else if(r.submitted_at){const a=document.createElement('a');a.textContent='自主重练';a.href='portal.html?'+new URLSearchParams({course:r.asset_id,exercise:r.exercise_id});action.append(a)}
 else if(!r.closed_at&&!['upcoming','ended'].includes(r.status)){const a=document.createElement('a');a.textContent='开始练习';a.href='portal.html?'+new URLSearchParams({course:r.asset_id,exercise:r.exercise_id,homework:r.batch_id});action.append(a)}
 if(isAdmin&&r.submitted_at&&options?.schedule_enabled!==false){
  const reassign=document.createElement('button');reassign.type='button';reassign.textContent='重新布置';reassign.onclick=()=>prepareReassignment(r);action.prepend(reassign);
 }
 if(r.wrong_items?.length)action.append(renderWrongItems(r.wrong_items));
 tr.append(action);$('rows').append(tr)}
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=isAdmin?5:4;td.textContent='暂无符合条件的功课。';tr.append(td);$('rows').append(tr)}
}
async function reload(){
 records=await call('homework-list');
 if(isAdmin){
  assignedStudentsByExercise=new Map();
  for(const record of records){
   const key=JSON.stringify({asset_id:record.asset_id,exercise_id:record.exercise_id});
   let students=assignedStudentsByExercise.get(key);
   if(!students){students=new Set();assignedStudentsByExercise.set(key,students);}
   students.add(record.student_id);
  }
  assignmentHistoryReady=true;
  updateAssignmentLabels();
 }
 render();
}
$('filter-view').onchange=()=>{if($('filter-view').value==='active')$('filter-month').value='';render()};$('filter-month').onchange=render;$('all-months').onclick=()=>{$('filter-month').value='';render()};
$('course').onchange=renderOptions;$('filter-student').onchange=render;$('filter-status').onchange=render;
$('student-options').addEventListener('change',updateAssignmentLabels);
$('select-all').onclick=()=>{const inputs=[...$('student-options').querySelectorAll('input')],checked=!inputs.every(i=>i.checked);inputs.forEach(i=>i.checked=checked);updateAssignmentLabels();};
$('reload').onclick=()=>busy(async()=>{await reload();$('status').textContent='已更新完成情况。'});
$('publish-form').onsubmit=e=>{e.preventDefault();busy(async()=>{
 const student_ids=[...$('student-options').querySelectorAll('input:checked')].map(i=>i.value),exercises=[...$('exercise-options').querySelectorAll('input:checked')].map(i=>JSON.parse(i.value));
 if(!student_ids.length||!exercises.length)throw Error('请至少选择一名学生和一套练习。');
 // Retain the request ID on a failed network response so retries cannot duplicate publication.
 const assignment={title:$('title').value.trim(),exercises,opens_local:$('open-date').value+'T'+$('open-time').value,due_local:$('due').value+'T'+$('due-time').value};
 if(!assignment.title||!$('open-date').value||!$('open-time').value||!$('due').value||!$('due-time').value)throw Error('请填写功课名称及开放、截止时间。');
 if(assignment.due_local<assignment.opens_local)throw Error('截止时间不能早于开放时间。');
 const key=JSON.stringify({student_ids,assignment});
 if(key!==publishKey){publishId=crypto.randomUUID();publishKey=key;}
 await call('homework-schedule',{schedule_id:publishId,student_ids,assignments:[{batch_id:publishId,...assignment}]});publishId=null;publishKey=null;
 $('publish-form').reset();resetPublishDates();renderOptions();
 $('status').textContent=`已为 ${student_ids.length} 名学生发布 ${exercises.length} 套练习。`;
 try{await reload()}catch{$('status').textContent+=' 功课已保存，列表暂未更新，请刷新查看。';}
})};
busy(async()=>{
 const s=session();if(!s)throw Error('请先返回课程页面登录。');isAdmin=s.type==='admin';$('heading').textContent=isAdmin?'功课管理':'我的功课';$('publish-form').hidden=!isAdmin;$('filter-student').parentElement.hidden=!isAdmin;$('student-th').hidden=!isAdmin;
 $('filter-view').value='active';$('filter-month').value=isAdmin?monthOf(new Date()):'';
 if(isAdmin){options=await call('homework-options');options.courses.forEach(c=>addOption($('course'),c.id,c.title));options.students.forEach(s=>addOption($('filter-student'),s.id,`${s.number}号 ${s.name}`));renderOptions();window.dispatchEvent(new Event('zx-homework-options'));
  resetPublishDates();
 }await reload();$('status').textContent=isAdmin?'日期已按新加坡时间填写，可调整后发布。':'点击开始练习，完整提交后会自动更新功课状态。';
});

// Refresh server-derived states on return to the page and while it remains open.
function refreshHomework(){if(!working&&session())reload().catch(()=>{$('status').textContent='状态暂未更新，请检查网络后刷新。'})}
window.addEventListener('pageshow',e=>{if(e.persisted)refreshHomework()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshHomework()});setInterval(()=>{if(!document.hidden)refreshHomework()},60000);
