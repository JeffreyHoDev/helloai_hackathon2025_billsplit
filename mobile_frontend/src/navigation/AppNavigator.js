import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getAuth, onAuthStateChanged } from 'firebase/auth';

import LoginPage from '../components/LoginPage';
import SignUpPage from '../components/SignUpPage';
import DashboardPage from '../components/DashboardPage';
import UploadReceiptPage from '../components/UploadReceiptPage';
import ReceiptDetailPage from '../components/ReceiptDetailPage';
import ProfilePage from '../components/ProfilePage';

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  const [user, setUser] = useState(null);
  const auth = getAuth();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
    });
    return unsubscribe;
  }, []);

  return (
    <NavigationContainer>
      <Stack.Navigator>
        {user ? (
          <>
            <Stack.Screen name="Dashboard" component={DashboardPage} />
            <Stack.Screen name="UploadReceipt" component={UploadReceiptPage} />
            <Stack.Screen name="ReceiptDetail" component={ReceiptDetailPage} />
            <Stack.Screen name="Profile" component={ProfilePage} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginPage} />
            <Stack.Screen name="SignUp" component={SignUpPage} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;