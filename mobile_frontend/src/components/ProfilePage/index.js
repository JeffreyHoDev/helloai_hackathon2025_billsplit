import React, { useState, useEffect } from 'react';
import { View, Text, Image, Button, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { getAuth } from 'firebase/auth';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../../config/firebase';

const ProfilePage = () => {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [profilePicture, setProfilePicture] = useState(null);
  const [qrCode, setQrCode] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        // Fetch full user details from our backend to get qrCodeURL
        try {
          const idToken = await currentUser.getIdToken();
          const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/user/me`, {
            headers: { 'Authorization': `Bearer ${idToken}` },
          });
          if (response.ok) {
            const userData = await response.json();
            if (userData.qrCodeURL) {
              setQrCode({ uri: userData.qrCodeURL });
            }
          }
        } catch (error) {
          console.error('Could not fetch user details:', error);
        }
      } else {
        router.replace('/login');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleImagePick = async (setImage) => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) {
      setImage({ uri: result.assets[0].uri });
    }
  };

  const handleUpload = async (image, endpoint, fieldName) => {
    if (!user || !image) {
      throw new Error('You must be logged in and select an image to upload.');
    }

    const formData = new FormData();

    if (Platform.OS === 'web') {
        const response = await fetch(image.uri);
        const blob = await response.blob();
        formData.append(fieldName, blob, 'photo.jpg');
    } else {
        const uriParts = image.uri.split('.');
        const fileType = uriParts[uriParts.length - 1];
        formData.append(fieldName, {
            uri: image.uri,
            name: `photo.${fileType}`,
            type: `image/${fileType}`,
        });
    }


    const idToken = await user.getIdToken();
    const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/user/${endpoint}`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${idToken}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || `Failed to upload ${endpoint}.`);
    }
  };

  const handleSubmit = async () => {
    if (!profilePicture && !qrCode) {
      alert('Please select an image to upload.');
      return;
    }

    setIsUploading(true);

    try {
      if (profilePicture) {
        await handleUpload(profilePicture, 'profile-picture', 'profilePicture');
      }
      if (qrCode) {
        await handleUpload(qrCode, 'qr-code', 'qrCode');
      }
      alert('Profile updated successfully!');
      router.replace('/dashboard'); // Navigate to dashboard after successful update
    } catch (error) {
      console.error('An error occurred during the upload process:', error);
      alert(`Upload failed: ${error.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#0000ff" />;
  }

  if (!user) {
    return <Text>User not found. Please log in again.</Text>;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Profile</Text>
      <View style={styles.profileDetails}>
        <Image source={{ uri: user.photoURL || 'https://via.placeholder.com/150' }} style={styles.profileImage} />
        <Text>Display Name: {user.displayName || 'Not set'}</Text>
        <Text>Email: {user.email}</Text>
      </View>

      <View style={styles.uploadSection}>
        <Button title="Select Profile Picture" onPress={() => handleImagePick(setProfilePicture)} />
        {profilePicture && <Image source={{ uri: profilePicture.uri }} style={styles.previewImage} />}

        <Button title="Select QR Code" onPress={() => handleImagePick(setQrCode)} />
        {qrCode && <Image source={{ uri: qrCode.uri }} style={styles.previewImage} />}

        <Button title="Save Changes" onPress={handleSubmit} disabled={isUploading} />
        {isUploading && <ActivityIndicator size="large" color="#0000ff" />} 
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        padding: 20,
    },
    header: {
        position: 'absolute',
        top: 20,
        left: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    profileDetails: {
        alignItems: 'center',
        marginBottom: 20,
    },
    profileImage: {
        width: 150,
        height: 150,
        borderRadius: 75,
        marginBottom: 10,
    },
    uploadSection: {
        width: '100%',
    },
    previewImage: {
        width: 150,
        height: 150,
        resizeMode: 'contain',
        alignSelf: 'center',
        marginVertical: 10,
    },
});

export default ProfilePage;