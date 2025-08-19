import React, { useState, useEffect } from 'react';
import { View, Text, Button, Image, TextInput, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity, Platform } from 'react-native';
import { getAuth } from 'firebase/auth';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { auth } from '../../config/firebase';

const UploadReceiptPage = () => {
  const router = useRouter();
  const [selectedImages, setSelectedImages] = useState([]);
  const [receiptTitle, setReceiptTitle] = useState('');
  const [aiItems, setAiItems] = useState([]);
  const [manualItems, setManualItems] = useState([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [friends, setFriends] = useState([]);
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchFriends = async () => {
      setLoading(true);
      setError(null);
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('User not authenticated.');
        const idToken = await user.getIdToken();

        const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) throw new Error('Failed to fetch friends.');
        const friendsData = await response.json();
        setFriends(friendsData);

        if (user) {
          setSelectedParticipants([{
            uid: user.uid,
            displayName: user.displayName || user.email,
            photoURL: user.photoURL,
          }]);
        }
      } catch (err) {
        console.error('Error fetching friends:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchFriends();
  }, []);

  const handleImagePick = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 1,
    });

    if (!result.canceled) {
      setSelectedImages(result.assets);
    }
  };

  const handleAnalyzeWithAI = async () => {
    if (selectedImages.length === 0) {
      setError('Please select images to analyze.');
      return;
    }

    setAiLoading(true);
    setError(null);
    setAiItems([]);

    const formData = new FormData();
    for (const image of selectedImages) {
      if (Platform.OS === 'web') {
        const response = await fetch(image.uri);
        const blob = await response.blob();
        formData.append('receipts', blob, 'receipt.jpg');
      } else {
        const uriParts = image.uri.split('.');
        const fileType = uriParts[uriParts.length - 1];
        formData.append('receipts', {
          uri: image.uri,
          name: `photo.${fileType}`,
          type: `image/${fileType}`,
        });
      }
    }

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/process-receipts`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to analyze receipt.');
      }

      const result = await response.json();
      console.log('AI Analysis Result:', result);

      let allItems = [];
      let totalTaxAmount = 0;
      let totalServiceChargeAmount = 0;

      if (result.receipts && Array.isArray(result.receipts)) {
        if (result.receipts.length > 0 && result.receipts[0].title) {
          setReceiptTitle(result.receipts[0].title);
        }

        result.receipts.forEach(receipt => {
          if (receipt.items && Array.isArray(receipt.items)) {
            const mappedItems = receipt.items.map(item => ({
              name: item.name,
              price: item.price,
              type: 'item',
            }));
            allItems = allItems.concat(mappedItems);
          }
          if (receipt.charges) {
            if (receipt.charges.tax) {
              totalTaxAmount += receipt.charges.tax;
            }
            if (receipt.charges.service_charge) {
              totalServiceChargeAmount += receipt.charges.service_charge;
            }
          }
        });
      }

      allItems.push({ name: 'Tax', price: totalTaxAmount, type: 'tax' });
      allItems.push({ name: 'Service Charge', price: totalServiceChargeAmount, type: 'service_charge' });
      setAiItems(allItems);

    } catch (err) {
      console.error('Error analyzing with AI:', err);
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveReceipt = async () => {
    const allItems = [...aiItems, ...manualItems];

    if (!receiptTitle.trim()) {
      setError('Receipt title is required.');
      return;
    }
    if (allItems.length === 0) {
      setError('Please add at least one item to the receipt.');
      return;
    }
    if (selectedParticipants.length === 0) {
      setError('Please select at least one participant.');
      return;
    }

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('receiptTitle', receiptTitle);
    formData.append('items', JSON.stringify(allItems));
    formData.append('participants', JSON.stringify(selectedParticipants));

    for (const image of selectedImages) {
      if (Platform.OS === 'web') {
        const response = await fetch(image.uri);
        const blob = await response.blob();
        formData.append('images', blob, 'image.jpg');
      } else {
        const uriParts = image.uri.split('.');
        const fileType = uriParts[uriParts.length - 1];
        formData.append('images', {
            uri: image.uri,
            name: `photo.${fileType}`,
            type: `image/${fileType}`,
        });
      }
    }

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipts`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save receipt.');
      }

      const result = await response.json();
      console.log('Receipt saved successfully:', result);
      alert('Receipt saved successfully!');
      router.replace('/dashboard');

    } catch (err) {
      console.error('Error saving receipt:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Upload New Receipt</Text>

      {error && <Text style={styles.errorMessage}>{error}</Text>}

      <Button title="Select Images" onPress={handleImagePick} />
      <View style={styles.imagePreviews}>
        {selectedImages.map((image, index) => (
          <Image key={index} source={{ uri: image.uri }} style={styles.imagePreview} />
        ))}
      </View>

      {selectedImages.length > 0 && (
        <Button title="Analyze with AI" onPress={handleAnalyzeWithAI} disabled={aiLoading} />
      )}

      {aiLoading && <ActivityIndicator size="large" color="#0000ff" />}

      <TextInput
        style={styles.inputField}
        placeholder="Receipt Title"
        value={receiptTitle}
        onChangeText={setReceiptTitle}
      />

      <Text style={styles.sectionTitle}>AI Items</Text>
      {aiItems.map((item, index) => (
        <View key={index} style={styles.itemContainer}>
          <Text>{item.name}</Text>
          <Text>${item.price.toFixed(2)}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Manual Items</Text>
        <View style={styles.manualItemInput}>
            <TextInput
            style={styles.inputField}
            placeholder="Item Name"
            value={newItemName}
            onChangeText={setNewItemName}
            />
            <TextInput
            style={styles.inputField}
            placeholder="Price"
            value={newItemPrice}
            onChangeText={setNewItemPrice}
            keyboardType="numeric"
            />
            <Button title="Add" onPress={() => {
                if (newItemName.trim() && newItemPrice.trim()) {
                    setManualItems([...manualItems, { name: newItemName, price: parseFloat(newItemPrice), type: 'item' }]);
                    setNewItemName('');
                    setNewItemPrice('');
                }
            }} />
        </View>
      {manualItems.map((item, index) => (
        <View key={index} style={styles.itemContainer}>
          <Text>{item.name}</Text>
          <Text>${item.price.toFixed(2)}</Text>
        </View>
      ))}

        <Text style={styles.sectionTitle}>Participants</Text>
        {friends.map(friend => (
            <TouchableOpacity
                key={friend.uid}
                style={styles.friendItem}
                onPress={() => {
                    if (selectedParticipants.some(p => p.uid === friend.uid)) {
                        if (friend.uid !== auth.currentUser.uid) {
                            setSelectedParticipants(selectedParticipants.filter(p => p.uid !== friend.uid));
                        }
                    } else {
                        setSelectedParticipants([...selectedParticipants, friend]);
                    }
                }}
            >
                <Text>{selectedParticipants.some(p => p.uid === friend.uid) ? '✅' : '⬜️'} {friend.displayName}</Text>
            </TouchableOpacity>
        ))}


      <Button title="Save Receipt" onPress={handleSaveReceipt} disabled={loading} />
      {loading && <ActivityIndicator size="large" color="#0000ff" />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    errorMessage: {
        color: 'red',
        marginBottom: 10,
    },
    imagePreviews: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginVertical: 10,
    },
    imagePreview: {
        width: 100,
        height: 100,
        margin: 5,
    },
    inputField: {
        width: '100%',
        height: 40,
        borderColor: 'gray',
        borderWidth: 1,
        marginBottom: 10,
        paddingHorizontal: 10,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginTop: 20,
        marginBottom: 10,
    },
    itemContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 5,
    },
    manualItemInput: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    friendItem: {
        paddingVertical: 5,
    },
});

export default UploadReceiptPage;