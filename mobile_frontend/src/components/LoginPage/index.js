import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Google from 'expo-auth-session/providers/google';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { GoogleAuthProvider, signInWithCredential, signInWithEmailAndPassword } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { auth } from '../../config/firebase';

WebBrowser.maybeCompleteAuthSession();

// Configure Google Sign-In for native
if (Platform.OS !== 'web') {
  GoogleSignin.configure({
    webClientId: '945869404169-ndbn0ie7tkicb9g7uskpr67ogrpjb3lr.apps.googleusercontent.com', // Get this from your google-services.json
  });
}

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Google Auth Hook for web
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: '945869404169-fo86pjf8ojdl90bnmpm7c1m8sve6jml0.apps.googleusercontent.com', // Get this from your google cloud console
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      const credential = GoogleAuthProvider.credential(id_token);
      signInWithCredential(auth, credential)
        .then(() => {
          console.log('User logged in successfully with Google on web!');
          router.replace('/dashboard');
        })
        .catch(err => {
          setError(err.message);
          console.error('Google login error on web:', err);
        });
    }
  }, [response]);

  const handleEmailLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      console.log('User logged in successfully with email!');
      router.replace('/dashboard');
    } catch (err) {
      setError(err.message);
      console.error('Email login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (Platform.OS === 'web') {
      promptAsync();
    } else {
      setLoading(true);
      setError(null);
      try {
        await GoogleSignin.hasPlayServices();
        const { idToken } = await GoogleSignin.signIn();
        const googleCredential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, googleCredential);
        console.log('User logged in successfully with Google!');
        router.replace('/dashboard');
      } catch (err) {
        setError(err.message);
        console.error('Google login error:', err);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to BillSplit</Text>
      <Text style={styles.subtitle}>Please enter your details to sign in.</Text>

      {error && <Text style={styles.errorMessage}>{error}</Text>}

      <TextInput
        style={styles.inputField}
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <TextInput
        style={styles.inputField}
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      {loading ? (
        <ActivityIndicator size="large" color="#0000ff" />
      ) : (
        <>
          <Button title="Sign In" onPress={handleEmailLogin} />
          <View style={styles.separator} />
          <Button title="Sign in with Google" onPress={handleGoogleLogin} disabled={!request && Platform.OS === 'web'} />
        </>
      )}

      <Text style={styles.signupPrompt}>
        Don't have an account?{' '}
        <Text style={styles.signupLink} onPress={() => router.push('/signup')}>
          Sign Up
        </Text>
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 20,
  },
  errorMessage: {
    color: 'red',
    marginBottom: 10,
  },
  inputField: {
    width: '100%',
    height: 40,
    borderColor: 'gray',
    borderWidth: 1,
    marginBottom: 10,
    paddingHorizontal: 10,
  },
  separator: {
    height: 20,
  },
  signupPrompt: {
    marginTop: 20,
  },
  signupLink: {
    color: 'blue',
  },
});

export default LoginPage;