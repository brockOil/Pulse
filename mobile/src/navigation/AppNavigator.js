import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ServerListScreen from '../screens/ServerListScreen';
import ChannelListScreen from '../screens/ChannelListScreen';
import ChannelViewScreen from '../screens/ChannelViewScreen';

const Stack = createNativeStackNavigator();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: '#1E1F22', card: '#1E1F22', border: '#2B2D31' },
};

const screenOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: '#1E1F22' },
};

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

function AppStack() {
  return (
    <SocketProvider>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="ServerList" component={ServerListScreen} />
        <Stack.Screen name="ChannelList" component={ChannelListScreen} />
        <Stack.Screen name="ChannelView" component={ChannelViewScreen} options={{ headerShown: true, headerStyle: { backgroundColor: '#1E1F22' }, headerTintColor: '#fff' }} />
      </Stack.Navigator>
    </SocketProvider>
  );
}

export default function AppNavigator() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#1E1F22', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#fff" size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      {token ? <AppStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
