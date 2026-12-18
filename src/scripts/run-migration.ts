import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase environment variables. Make sure SUPABASE_SERVICE_KEY is set.');
  console.log('You can find your service key in the Supabase dashboard under Settings > API');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runMigration() {
  console.log('🚀 Running element selection migration...\n');

  const migrationSql = `
-- Add element selection columns to matches table
ALTER TABLE matches 
ADD COLUMN IF NOT EXISTS player1_element element_type DEFAULT NULL,
ADD COLUMN IF NOT EXISTS player2_element element_type DEFAULT NULL;

-- Add comments
COMMENT ON COLUMN matches.player1_element IS 'Element selected by player 1';
COMMENT ON COLUMN matches.player2_element IS 'Element selected by player 2';
`;

  try {
    // Execute the migration
    const { error } = await supabase.rpc('exec_sql', {
      query: migrationSql
    });

    if (error) {
      // Try direct approach if RPC doesn't exist
      console.log('⚠️  exec_sql RPC not available, manual migration needed');
      console.log('\n📋 Please run this SQL in your Supabase SQL editor:\n');
      console.log(migrationSql);
      console.log('\nGo to: https://supabase.com/dashboard/project/_/sql/new');
      return;
    }

    console.log('✅ Migration completed successfully!');
    console.log('   - Added player1_element column');
    console.log('   - Added player2_element column');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    console.log('\n📋 Please run this SQL manually in your Supabase SQL editor:\n');
    console.log(migrationSql);
    console.log('\nGo to: https://supabase.com/dashboard/project/_/sql/new');
  }
}

// Run the migration
runMigration().catch(console.error);