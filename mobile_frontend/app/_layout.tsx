import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="dashboard" />
      <Stack.Screen name="upload" />
      <Stack.Screen name="receipt/[id]" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="friends" options={{ headerShown: true, title: 'Friend Management' }} />
      <Stack.Screen name="search-users" options={{ headerShown: true, title: 'Search Users' }} />
    </Stack>
  );
}