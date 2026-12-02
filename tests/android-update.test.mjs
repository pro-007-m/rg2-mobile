import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {mountAndroidUpdate} from '../data/android-update.mjs';

function fixture() {
  const {window} = new JSDOM(`<!DOCTYPE html><p id="android-update-store">Магазин</p>
    <div id="android-update-controls" hidden>
      <button id="android-update-check">check</button><button id="android-update-download" hidden>download</button>
      <button id="android-update-install" hidden>install</button><button id="android-update-cancel" hidden>cancel</button>
      <progress id="android-update-progress" max="100" hidden></progress><p id="android-update-status"></p>
    </div>`);
  const {document} = window;
  const events = [];
  mountAndroidUpdate({document, window, post: action => events.push(action)});
  const element = name => document.getElementById(`android-update-${name}`);
  const status = (phase, extras={}) => window.dispatchEvent(new window.CustomEvent('twistforge:update', {
    detail:{enabled:true, phase, message:`state ${phase}`, ...extras}
  }));
  return {window, element, events, status};
}

test('checking, download, install and cancel each need a separate explicit action', () => {
  const {window, element, events, status} = fixture();
  assert.deepEqual(events, ['update-status']);
  assert.equal(element('controls').hidden, true);
  status('idle');
  assert.equal(element('store').hidden, true);
  element('download').click();
  assert.deepEqual(events, ['update-status']);
  element('check').click();
  status('checking');
  assert.equal(element('cancel').hidden, false);
  element('cancel').click();
  status('available', {version:'1.4.0'});
  assert.equal(element('download').textContent, 'Скачать APK 1.4.0');
  assert.equal(element('install').hidden, true);
  element('download').click();
  status('downloading', {progress:54});
  assert.equal(element('progress').hidden, false);
  assert.equal(element('progress').value, 54);
  status('ready');
  assert.equal(element('install').hidden, false);
  assert.deepEqual(events, ['update-status','update-check','update-cancel','update-download']);
  element('install').click();
  status('permission');
  element('install').click();
  status('installer');
  assert.equal(element('install').hidden, true);
  assert.deepEqual(events, ['update-status','update-check','update-cancel','update-download','update-install','update-install']);
  window.close();
});

test('download error is retryable and store build hides self updates', () => {
  const {window, element, events, status} = fixture();
  status('error', {retry:'download', message:'<img onerror=alert(1)>'});
  assert.equal(element('check').hidden, false);
  assert.equal(element('download').hidden, false);
  assert.equal(element('status').children.length, 0);
  status('idle', {enabled:false});
  assert.equal(element('controls').hidden, true);
  element('check').click();
  assert.deepEqual(events, ['update-status']);
  window.close();
});
