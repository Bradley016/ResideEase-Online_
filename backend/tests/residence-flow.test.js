import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {config} from 'dotenv';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

test('residence assignment, access boundaries, and persistent notifications', async()=>{
  config({path:process.env.RESIDEEASE_TEST_ENV || '.env'});
  const originalUrl=process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(originalUrl,'Set TEST_DATABASE_URL or DATABASE_URL for an isolated test schema');
  const schema=`resideease_test_${process.pid}_${Date.now()}`;
  const management=new pg.Pool({connectionString:originalUrl});
  let pool,server;
  try {
    await management.query(`CREATE SCHEMA ${schema}`);
    const url=new URL(originalUrl);url.searchParams.set('options',`-c search_path=${schema}`);
    process.env.DATABASE_URL=url.toString();process.env.JWT_SECRET='isolated-residence-flow-test-secret';
    ({pool}=await import('../database/pool.js'));
    await pool.query(readFileSync(new URL('../database/schema.sql',import.meta.url),'utf8'));
    // Migration must also work when reapplied to an existing installation.
    await pool.query(readFileSync(new URL('../database/migrations/001-residence-maintenance.sql',import.meta.url),'utf8'));
    await pool.query(readFileSync(new URL('../database/migrations/002-student-roster.sql',import.meta.url),'utf8'));
    const hash=await bcrypt.hash('test-password',4);
    const {rows:[admin]}=await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Test admin','admin@example.test',$1,'admin') RETURNING id",[hash]);
    await pool.query(readFileSync(new URL('../database/migrations/003-login-numbers.sql',import.meta.url),'utf8'));
    admin.login_number=(await pool.query('SELECT login_number FROM users WHERE id=$1',[admin.id])).rows[0].login_number;
    assert.equal(admin.login_number,`ADM-${String(admin.id).padStart(6,'0')}`,'migration assigns existing administrators a login number');
    await pool.query("INSERT INTO properties(name,room_count) VALUES('Botlogile',116)");
    await pool.query(readFileSync(new URL('../database/migrations/004-residence-normalization.sql',import.meta.url),'utf8'));
    const normalizedResidences=await pool.query(
      "SELECT id,name FROM properties WHERE lower(trim(name))='botlogile'"
    );
    assert.equal(normalizedResidences.rows.length,1,'migration consolidates case-only duplicate properties');
    assert.equal(normalizedResidences.rows[0].name,'BOTLOGILE','migration preserves the canonical seeded residence name');
    const app=(await import('../app.js')).default;
    server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}/api/v1`;
    const token=id=>jwt.sign({userId:id},process.env.JWT_SECRET);
    const call=async(method,path,user,body,contentType='application/json')=>{
      const headers={};
      if(user)headers.Authorization=`Bearer ${token(user)}`;
      if(body!==undefined)headers['Content-Type']=contentType;
      const requestBody=body===undefined?undefined:contentType==='application/json'?JSON.stringify(body):body;
      const response=await fetch(base+path,{method,headers,...(requestBody!==undefined?{body:requestBody}:{})});
      return {status:response.status,...await response.json()};
    };
    const property=async(name,roomCount=2)=>{
      const response=await call('POST','/properties',admin.id,{name,roomCount});
      assert.equal(response.status,201);
      return response.data;
    };
    assert.equal((await call('POST','/properties',admin.id,{name:'Missing capacity'})).status,400);
    const registrationOptions=await call('GET','/auth/registration-options');
    assert.equal(registrationOptions.status,200);
    assert.ok(registrationOptions.data.residences.some(residence=>residence.name.toLowerCase()==='botlogile'),'signup options include properties that do not yet have room rows');
    assert.equal(registrationOptions.data.rosterAvailable,false);
    assert.equal((await call('POST','/properties',admin.id,{name:' botlogile ',roomCount:116})).status,409,'case-insensitive duplicate property names are rejected');
    const a=await property('Residence A',2),b=await property('Residence B',1);
    const botlogile=await pool.query("SELECT room_count FROM properties WHERE name='BOTLOGILE'");
    assert.equal(botlogile.rows[0].room_count,116,'BOTLOGILE is seeded with its room capacity');
    const properties=await call('GET','/properties',admin.id);assert.equal(properties.data.length,3,'empty residences, including the seeded residence, are listed');
    assert.equal(properties.data.find(item=>item.id===a.id).room_count,2);
    const roomA=(await call('POST','/rooms',admin.id,{propertyId:a.id,roomNumber:'101'})).data;
    const roomB=(await call('POST','/rooms',admin.id,{propertyId:b.id,roomNumber:'201'})).data;
    const rosterCsv=[
      'Name,Student Number,Email,Residence,Room Number',
      'Student,STU001,student@example.test,Residence A,101',
      'Other student,STU002,other@example.test,Residence B,201',
      'Extra student,STU003,extra@example.test,Residence A,B204',
    ].join('\r\n');
    const signup=async(details)=>call('POST','/auth/sign-up',null,details);
    const studentResult=await signup({
      name:'Student',studentNumber:'stu001',email:'student@example.test',password:'test-password',
      propertyId:a.id,roomId:roomA.id,
    });
    assert.equal(studentResult.status,201,'students can create a provisional account before a roster exists, even if they select a room');
    assert.equal(studentResult.data.user.roster_verified,false);
    assert.equal(studentResult.data.user.room_id,null);
    assert.equal(studentResult.data.user.residence_id,a.id,'provisional signup keeps the selected residence');
    const provisionalSignIn=await call('POST','/auth/sign-in',null,{
      identifier:' stu001 ',password:'test-password',
    });
    assert.equal(provisionalSignIn.status,200,'students can sign in by student number');
    assert.equal((await call('POST','/auth/sign-in',null,{
      identifier:'student@example.test',password:'test-password',
    })).status,401,'email is no longer accepted as the login identifier');
    assert.equal((await call('POST','/tickets',studentResult.data.user.id,{
      title:'Pending verification',category:'other',
    })).status,403,'provisional accounts cannot submit tickets');
    const imported=await call('POST','/students/roster',admin.id,Buffer.from(rosterCsv),'text/csv');
    assert.equal(imported.status,200);assert.deepEqual(imported.data,{imported:3,roomsCreated:1});
    const verifiedStudent=await pool.query(
      'SELECT room_id,residence_id,roster_verified FROM users WHERE id=$1',[studentResult.data.user.id]
    );
    assert.equal(verifiedStudent.rows[0].room_id,roomA.id,'roster import assigns the matching provisional student room');
    assert.equal(verifiedStudent.rows[0].residence_id,a.id,'roster import confirms the student residence');
    assert.equal(verifiedStudent.rows[0].roster_verified,true,'roster import verifies a matching provisional student');
    assert.equal((await call('GET','/auth/registration-options')).data.rosterAvailable,true,'registration options reflect the uploaded roster');
    assert.equal((await signup({
      name:'Unknown student',studentNumber:'STU999',email:'unknown@example.test',password:'test-password',
    })).status,400,'roster-backed signup requires a residence and allocated room');
    assert.equal((await call('POST','/rooms',admin.id,{propertyId:a.id,roomNumber:'B205'})).status,409,'manual room creation respects the property capacity');
    const duplicateRoomRoster=await call('POST','/students/roster',admin.id,Buffer.from([
      'Name,Student Number,Email,Residence,Room Number',
      'One,STU010,one@example.test,Residence A,101',
      'Two,STU011,two@example.test,Residence A,101',
    ].join('\n')),'text/csv');
    assert.equal(duplicateRoomRoster.status,400,'one room cannot be assigned to multiple roster students');
    const overCapacityRoster=await call('POST','/students/roster',admin.id,Buffer.from([
      'Name,Student Number,Email,Residence,Room Number',
      'One,STU010,one@example.test,Residence B,201',
      'Two,STU011,two@example.test,Residence B,202',
    ].join('\n')),'text/csv');
    assert.equal(overCapacityRoster.status,400,'roster allocations cannot exceed the property room count');
    const student=studentResult.data.user;
    const otherResult=await signup({name:'Other student',studentNumber:'STU002',email:'other@example.test',password:'test-password',propertyId:b.id,roomId:roomB.id});
    assert.equal(otherResult.status,201);
    const roomOptions=await call('GET','/rooms');
    assert.equal(roomOptions.data.find(room=>room.id===roomA.id).available,false,'claimed rooms are unavailable to new accounts');
    assert.equal(roomOptions.data.find(room=>room.id===roomB.id).available,false);
    const mismatchedSignup=await signup({name:'Student',studentNumber:'STU001',email:'student@example.test',password:'test-password',propertyId:b.id,roomId:roomB.id});
    assert.equal(mismatchedSignup.status,403,'student details and room must match the roster');
    const occupiedSignup=await signup({name:'Student',studentNumber:'STU001',email:'student@example.test',password:'test-password',propertyId:a.id,roomId:roomA.id});
    assert.equal(occupiedSignup.status,409,'a room already claimed by a student cannot be claimed again');
    const staff=async(name,propertyId)=>call('POST','/staff',admin.id,{name,email:name+'@example.test',password:'test-password',role:'maintenance',propertyId});
    const newAdmin=await call('POST','/staff',admin.id,{
      name:'New Admin',email:'newadmin@example.test',password:'test-password',role:'admin',
    });
    assert.equal(newAdmin.status,201);
    assert.equal(newAdmin.data.login_number,`ADM-${String(newAdmin.data.id).padStart(6,'0')}`);
    assert.equal((await call('POST','/auth/sign-in',null,{
      identifier:newAdmin.data.login_number,password:'test-password',
    })).status,200,'new administrators can sign in with their generated admin number');
    assert.equal((await staff('missing',undefined)).status,400,'maintenance residence required');
    assert.equal((await staff('invalid',9999)).status,400,'invalid residence rejected');
    const workerA=(await staff('workerA',a.id)).data,workerB=(await staff('workerB',b.id)).data;
    assert.equal(workerA.role,'maintenance','admin-created staff is stored with a staff role, not student');
    assert.equal(workerA.login_number,`STAFF-${String(workerA.id).padStart(6,'0')}`,'maintenance accounts receive generated staff login numbers');
    assert.equal((await call('POST','/auth/sign-in',null,{
      identifier:workerA.login_number,password:'test-password',
    })).status,200,'maintenance can sign in with their generated staff number');
    assert.equal((await pool.query('SELECT role FROM users WHERE id=$1',[workerA.id])).rows[0].role,'maintenance');
    assert.equal((await staff('duplicate',a.id)).status,409,'one maintainer per residence');
    assert.equal((await call('POST','/students/roster',workerA.id,Buffer.from(rosterCsv),'text/csv')).status,403,'roster uploads are admin-only');
    const other=otherResult.data.user;
    assert.equal((await call('GET','/students',admin.id)).status,200);
    assert.equal((await call('GET','/students',workerA.id)).status,403,'student account list is admin-only');
    assert.equal((await call('DELETE',`/users/${admin.id}`,admin.id)).status,400,'admins cannot delete administrator accounts');
    assert.equal((await call('DELETE',`/users/${student.id}`,workerA.id)).status,403,'staff cannot delete accounts');
    const ticketA=(await call('POST','/tickets',student.id,{title:'Leaking tap',category:'plumbing'})).data;
    const ticketB=(await call('POST','/tickets',other.id,{title:'Broken light',category:'electrical'})).data;
    assert.deepEqual((await call('GET','/tickets',workerA.id)).data.map(t=>t.id),[ticketA.id]);
    assert.equal((await call('GET',`/tickets/${ticketB.id}`,workerA.id)).status,403);
    assert.equal((await call('PATCH',`/tickets/${ticketB.id}`,workerA.id,{status:'resolved'})).status,403);
    assert.equal((await call('POST',`/tickets/${ticketB.id}/comments`,workerA.id,{body:'Not allowed'})).status,403);
    assert.equal((await call('POST','/tickets',workerA.id,{title:'Wrong room',category:'other',roomId:roomB.id})).status,403);
    assert.equal((await call('PATCH',`/tickets/${ticketA.id}`,student.id,{assignedTo:workerA.id})).status,403);
    assert.equal((await call('PATCH',`/tickets/${ticketA.id}`,workerA.id,{assignedTo:workerA.id})).status,403);
    assert.equal((await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerB.id})).status,400,'wrong residence assignment rejected');
    assert.equal((await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:admin.id})).status,400,'admin is not a maintenance assignee');
    const assigned=await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerA.id});
    assert.equal(assigned.status,200);assert.equal(assigned.data.status,'assigned');
    let notifications=(await call('GET','/notifications',workerA.id)).data;
    assert.equal(notifications.unread,1);assert.equal(notifications.items[0].ticket_id,ticketA.id);
    assert.equal((await call('GET','/notifications',workerB.id)).data.items.length,0);
    assert.equal((await call('PATCH',`/notifications/${notifications.items[0].id}/read`,workerB.id,{})).status,404,'cannot read another staff notification');
    await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerA.id});
    await call('PATCH',`/tickets/${ticketA.id}`,workerA.id,{status:'in_progress'});
    assert.equal((await call('GET','/notifications',workerA.id)).data.items.length,1,'no duplicate on unchanged assignment or status update');
    await call('PATCH',`/notifications/${notifications.items[0].id}/read`,workerA.id,{});
    notifications=(await call('GET','/notifications',workerA.id)).data;assert.equal(notifications.unread,0);assert.ok(notifications.items[0].read_at);
    const {rows:[legacy]}=await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Legacy','legacy@example.test',$1,'maintenance') RETURNING id",[hash]);
    assert.equal((await call('GET','/tickets',legacy.id)).data.length,0,'unassigned legacy worker has no residence access');
    const c=await property('Residence C');
    const xlsx=Buffer.from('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','base64');
    const excelImport=await call(
      'POST','/students/roster',admin.id,xlsx,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.equal(excelImport.status,200);assert.deepEqual(excelImport.data,{imported:1,roomsCreated:1});
    assert.equal((await call('PATCH',`/staff/${legacy.id}/residence`,admin.id,{propertyId:c.id})).status,200);
    assert.equal((await call('PATCH',`/staff/${workerA.id}/residence`,admin.id,{propertyId:null})).status,409,'cannot unlink staff with active tickets');
    assert.equal((await call('PATCH',`/staff/${legacy.id}/residence`,admin.id,{propertyId:null})).status,200,'can unlink staff with no active tickets');
    assert.equal((await call('PATCH',`/staff/${workerA.id}/residence`,admin.id,{propertyId:c.id})).status,409,'active tickets prevent moving');
    await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:null});
    assert.equal((await call('GET',`/staff?propertyId=${a.id}`,admin.id)).data[0].id,workerA.id);
    // Atomic failure: notification insert failure must roll back ticket assignment.
    await pool.query("ALTER TABLE notifications ADD CONSTRAINT fail_test_notifications CHECK (message='deliberately impossible') NOT VALID");
    assert.equal((await call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerA.id})).status,500);
    assert.equal((await call('GET',`/tickets/${ticketA.id}`,admin.id)).data.assigned_to,null,'ticket and notification commit together');
    await pool.query('ALTER TABLE notifications DROP CONSTRAINT fail_test_notifications');
    const duplicateRace=await Promise.all([call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerA.id}),call('PATCH',`/tickets/${ticketA.id}`,admin.id,{assignedTo:workerA.id})]);
    assert.ok(duplicateRace.every(result=>result.status===200));
    assert.equal((await call('GET','/notifications',workerA.id)).data.items.length,2,'concurrent identical assignment creates one additional notification');
    await call('PATCH',`/tickets/${ticketA.id}`,workerA.id,{status:'resolved'});
    assert.equal((await call('PATCH',`/staff/${workerA.id}/residence`,admin.id,{propertyId:c.id})).status,200);
    assert.equal((await call('GET','/notifications',workerA.id)).data.items.length,0,'old residence notifications are hidden after moving');
    assert.equal((await call('GET',`/tickets/${ticketA.id}`,workerA.id)).status,403,'old residence tickets are inaccessible after moving');

    await call('PATCH',`/tickets/${ticketB.id}`,admin.id,{assignedTo:workerB.id});
    await call('POST',`/tickets/${ticketB.id}/comments`,workerB.id,{body:'Staff comment to clean up'});
    const deleteStaff=await call('DELETE',`/users/${workerB.id}`,admin.id);
    assert.equal(deleteStaff.status,200);assert.equal(deleteStaff.data.role,'maintenance');
    const retainedTicket=await call('GET',`/tickets/${ticketB.id}`,admin.id);
    assert.equal(retainedTicket.status,200,'deleting assigned staff preserves tickets created by other users');
    assert.equal(retainedTicket.data.assigned_to,null,'staff deletion unassigns their tickets');
    assert.equal(retainedTicket.data.comments.length,0,'staff-authored comments are removed');

    await call('POST',`/tickets/${ticketA.id}/comments`,student.id,{body:'Student comment to clean up'});
    const deleteStudent=await call('DELETE',`/users/${student.id}`,admin.id);
    assert.equal(deleteStudent.status,200);assert.equal(deleteStudent.data.role,'student');
    assert.equal((await pool.query('SELECT id FROM users WHERE id=$1',[student.id])).rows.length,0);
    assert.equal((await call('GET',`/tickets/${ticketA.id}`,admin.id)).status,404,'deleting a student removes their tickets and comments');
    const deleteTicketOwner=await call('DELETE',`/users/${other.id}`,admin.id);
    assert.equal(deleteTicketOwner.status,200);
    assert.equal((await call('GET',`/tickets/${ticketB.id}`,admin.id)).status,404,'student deletion removes their submitted tickets');
    assert.equal((await call('DELETE','/users/2147483647',admin.id)).status,404,'unknown accounts return not found');
    assert.equal((await call('DELETE','/users/0',admin.id)).status,400,'invalid account IDs are rejected');
    assert.equal((await call('PATCH','/auth/profile',workerA.id,{
      name:'Student',email:'student@example.test',currentPassword:'test-password',
    })).status,403,'only admins can update an admin profile');
    assert.equal((await call('PATCH','/auth/profile',admin.id,{
      name:'Updated Admin',email:'admin@example.test',currentPassword:'wrong-password',
    })).status,400,'wrong current password is rejected without ending the session');
    const updatedProfile=await call('PATCH','/auth/profile',admin.id,{
      name:'  Updated   Admin ',email:'ADMIN@example.test',
      currentPassword:'test-password',newPassword:'updated-password',
    });
    assert.equal(updatedProfile.status,200);
    assert.equal(updatedProfile.data.name,'Updated Admin');
    assert.equal(updatedProfile.data.email,'admin@example.test');
    assert.equal(updatedProfile.data.role,'admin');
    assert.equal(Object.prototype.hasOwnProperty.call(updatedProfile.data,'password_hash'),false);
    const profileSignIn=await call('POST','/auth/sign-in',null,{
      identifier:admin.login_number,password:'updated-password',
    });
    assert.equal(profileSignIn.status,200,'admins can sign in with their generated admin number');
    await pool.query('ALTER TABLE properties DROP COLUMN room_count');
    await pool.query("SELECT setval(pg_get_serial_sequence('properties','id'),1,false)");
    await pool.query(readFileSync(new URL('../database/migrations/002-student-roster.sql',import.meta.url),'utf8'));
    await pool.query('UPDATE properties SET room_count=1 WHERE id=$1',[a.id]);
    await pool.query(readFileSync(new URL('../database/migrations/004-residence-normalization.sql',import.meta.url),'utf8'));
    assert.equal((await pool.query('SELECT room_count FROM properties WHERE id=$1',[a.id])).rows[0].room_count,2,'migration backfills capacity from existing room records');
    console.log('Verified residence validation, unique mapping, legacy mapping, per-role ticket access, assignment, unread/read ownership, deduplication, and atomic rollback.');
  } finally {
    if(server)await new Promise(resolve=>server.close(resolve));
    if(pool)await pool.end();
    await management.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await management.end();
  }
});
