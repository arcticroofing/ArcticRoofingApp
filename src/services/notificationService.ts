import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform, Alert } from 'react-native';
import { supabase } from './supabase'; // adjust path if needed

// Configure how notifications are handled
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Register device for push notifications and upsert the token into Supabase.
 * - userId: homeowner id (string). Passing it will associate token to the user.
 * Returns the push token (Expo token) or null.
 */
export async function registerForPushNotifications(userId?: string): Promise<string | null> {
  let token: string | null = null;

  // Android channel
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Project Updates',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#96D7FE',
        sound: 'default',
      });
    } catch (err) {
      console.warn('Failed to set Android channel', err);
    }
  }

  if (!Device.isDevice) {
    console.warn('Push notifications require a physical device.');
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true, allowAnnouncements: true },
      });
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      Alert.alert(
        'Notifications Disabled',
        'Enable notifications in Settings to receive project updates.',
        [{ text: 'OK' }]
      );
      return null;
    }

    // Expo push token works across platforms in Expo-managed apps
    const tokenData = await Notifications.getExpoPushTokenAsync();
    token = tokenData.data;
    console.log('✅ Push token:', token);
  } catch (error) {
    console.error('❌ Error getting push token:', error);
    return null;
  }

  // Upsert token into Supabase push_tokens table so worker can find it
  if (userId && token) {
    try {
      await supabase.from('push_tokens').upsert(
        {
          user_id: userId,
          token,
          platform: Platform.OS,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'token' }
      );
      console.log('✅ Push token upserted to DB for user:', userId);
    } catch (err) {
      console.warn('❌ Failed to upsert push token to Supabase:', err);
    }
  } else {
    if (!userId) console.warn('Push token obtained but no userId provided — token not associated to user.');
  }

  return token;
}

/**
 * Remove push token(s) from DB. If token provided will remove that token only,
 * else will remove all tokens for the userId.
 */
export async function removePushToken(userId?: string, token?: string) {
  try {
    if (token) {
      await supabase.from('push_tokens').delete().eq('token', token);
      console.log('✅ Removed push token (by token).');
      return;
    }
    if (userId) {
      await supabase.from('push_tokens').delete().eq('user_id', userId);
      console.log('✅ Removed push tokens for user:', userId);
      return;
    }
    console.warn('removePushToken called without userId or token.');
  } catch (err) {
    console.warn('❌ removePushToken error:', err);
  }
}

/**
 * Setup foreground/response listeners. Returns an unsubscribe function.
 * - onNotification: called when a notification is received in foreground.
 * - onResponse: called when the user interacts/taps a notification.
 */
export function setupNotificationListeners(
  onNotification?: (notification: Notifications.Notification) => void,
  onResponse?: (response: Notifications.NotificationResponse) => void
) {
  const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    console.log('Notification received (foreground):', notification);
    if (onNotification) onNotification(notification);
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    console.log('Notification response:', response);
    if (onResponse) onResponse(response);
  });

  return () => {
    try {
      receivedSub.remove();
      responseSub.remove();
    } catch (err) {
      console.warn('Failed to remove notification listeners', err);
    }
  };
}

/**
 * Show a local notification immediately (useful for confirmations).
 */
export async function sendLocalNotification(title: string, body: string, data?: any) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: data || {},
        badge: 1,
      },
      trigger: null,
    });
    console.log('✅ Local notification scheduled:', title);
  } catch (error) {
    console.error('❌ Error sending local notification:', error);
  }
}
