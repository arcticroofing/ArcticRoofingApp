import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HomeownerLogin } from '../screens/HomeownerLogin';
import { HomeownerDashboard } from '../screens/HomeownerDashboard';

const Stack = createNativeStackNavigator();

export const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="HomeownerLogin"
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="HomeownerLogin" component={HomeownerLogin} />
        <Stack.Screen name="HomeownerDashboard" component={HomeownerDashboard} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
