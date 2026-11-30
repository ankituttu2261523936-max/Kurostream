'use strict';

const config = require('../config/env');
const SqliteStore = require('./sqlite-store');
const SupabaseStore = require('./supabase-client');

let activeStore = null;

function getDb() {
  if (!activeStore) {
    activeStore = config.supabase.enabled ? new SupabaseStore() : new SqliteStore();
  }
  return activeStore;
}

function getStorageMode() {
  return config.supabase.enabled ? 'supabase' : 'sqlite-demo';
}

module.exports = { getDb, getStorageMode };
