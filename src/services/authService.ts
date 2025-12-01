import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export interface Homeowner {
  id: string;
  email: string;
  name: string;
  projectId: string;
}

export const loginHomeowner = async (email: string, password: string): Promise<Homeowner | null> => {
  try {
    const { data, error } = await supabase
      .from('homeowners')
      .select('*')
      .eq('email', email.toLowerCase())
      .eq('password_hash', password)
      .single();

    if (error || !data) return null;

    const homeowner: Homeowner = {
      id: data.id,
      email: data.email,
      name: data.name,
      projectId: data.project_id,
    };

    return homeowner;
  } catch (error) {
    return null;
  }
};

export const saveSession = async (homeowner: Homeowner): Promise<void> => {
  console.log('💾 Saving session:', homeowner);
  await AsyncStorage.setItem('currentHomeowner', JSON.stringify(homeowner));
  const expiryTime = Date.now() + (90 * 24 * 60 * 60 * 1000);
  await AsyncStorage.setItem('homeownerExpiry', expiryTime.toString());
  console.log('✅ Session saved successfully');
};

export const getSession = async (): Promise<Homeowner | null> => {
  try {
    console.log('🔍 Getting session from AsyncStorage...');
    
    const stored = await AsyncStorage.getItem('currentHomeowner');
    const expiry = await AsyncStorage.getItem('homeownerExpiry');
    
    console.log('📦 Stored data:', stored ? 'Found' : 'Not found');
    console.log('⏰ Expiry:', expiry);
    
    if (!stored || !expiry) {
      console.log('❌ No session data found');
      return null;
    }
    
    const expiryTime = parseInt(expiry);
    const now = Date.now();
    
    console.log('⏰ Expiry time:', new Date(expiryTime).toLocaleString());
    console.log('⏰ Current time:', new Date(now).toLocaleString());
    
    if (now > expiryTime) {
      console.log('⏰ Session expired');
      await clearSession();
      return null;
    }
    
    const homeowner = JSON.parse(stored);
    console.log('✅ Session valid:', homeowner);
    return homeowner;
  } catch (error) {
    console.error('❌ Error getting session:', error);
    return null;
  }
};

export const clearSession = async (): Promise<void> => {
  console.log('🗑️ Clearing session');
  await AsyncStorage.removeItem('currentHomeowner');
  await AsyncStorage.removeItem('homeownerExpiry');
};
