import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyStorageServing,runStorageMigration} from './storage-migration-run.mjs';
const sha='a'.repeat(40);
test('operator verifies exact schema-compatible application before opening database connection',async()=>{
 const response=body=>async()=>Response.json(body);
 await assert.rejects(verifyStorageServing(sha,response({commitSha:sha,storageLayouts:[4]})),/compatible/);
 await assert.rejects(verifyStorageServing(sha,response({commitSha:'b'.repeat(40),storageLayouts:[4,5]})),/serving/);
 assert.equal(await verifyStorageServing(sha,response({commitSha:sha,storageLayouts:[4,5]})),true);
 await assert.rejects(runStorageMigration({store:{pool:{connect:()=>assert.fail('must not connect')}},servingSha:sha,action:'apply',verifyServing:async()=>{throw Error('not serving');}}),/not serving/);
});
test('operator rejects unknown action or malformed SHA before verification',async()=>{
 await assert.rejects(runStorageMigration({servingSha:'bad',action:'apply'}),/Invalid/);
 await assert.rejects(runStorageMigration({servingSha:sha,action:'erase'}),/Invalid/);
});
