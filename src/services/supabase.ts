import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://hiljenivlgbqchveansb.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhpbGplbml2bGdicWNodmVhbnNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI5MDY1ODgsImV4cCI6MjA3ODQ4MjU4OH0.20nbAxcnJ9ztLMG6aAApqYzZYjhMH6i4K_xumAs1F1g';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
