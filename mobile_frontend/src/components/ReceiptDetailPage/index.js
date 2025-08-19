import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Button, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { auth } from '../../config/firebase';

const ReceiptDetailPage = () => {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const [editingItemIndex, setEditingItemIndex] = useState(null);
  const [editedItemName, setEditedItemName] = useState('');
  const [editedItemPrice, setEditedItemPrice] = useState('');
  const [newParticipantName, setNewParticipantName] = useState('');
  const [friends, setFriends] = useState([]);
  const [filteredFriends, setFilteredFriends] = useState([]);
  const [selectedFriendUid, setSelectedFriendUid] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      } else {
        router.replace('/login');
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchReceiptDetails = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipts/${id}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        throw new Error('Failed to fetch receipt details.');
      }
      const data = await response.json();
      const processedReceipt = {
        ...data.receipt,
        items: data.receipt.items.map(item => ({
          ...item,
          status: item.status || null,
          requestedBy: item.requestedBy || null,
          claimedBy: item.claimedBy || null,
        })),
      };
      setReceipt(processedReceipt);
    } catch (err) {
      console.error('Error fetching receipt details:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    fetchReceiptDetails();
  }, [fetchReceiptDetails]);

  useEffect(() => {
    const fetchFriends = async () => {
      if (!user) return;
      try {
        const idToken = await user.getIdToken();
        const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) {
          throw new Error('Failed to fetch friends.');
        }
        const data = await response.json();
        setFriends(data);
      } catch (err) {
        console.error('Error fetching friends:', err);
        setError(err.message);
      }
    };
    fetchFriends();
  }, [user]);

  const handleItemSelection = (itemIndex) => {
    setSelectedItems(prev =>
      prev.includes(itemIndex) ? prev.filter(i => i !== itemIndex) : [...prev, itemIndex]
    );
  };

  const handleSubmitSelectedItems = async () => {
    if (!user || !receipt || selectedItems.length === 0) return;

    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipts/${id}/items/request-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ itemIndices: selectedItems, requestingUserUid: user.uid }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to submit selected items.');
      }

      alert('Selected items submitted for confirmation!');
      setSelectedItems([]);
      fetchReceiptDetails();
    } catch (err) {
      console.error('Error submitting selected items:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#0000ff" />;
  }

  if (error) {
    return <Text style={styles.errorMessage}>Error: {error}</Text>;
  }

  if (!receipt) {
    return <Text>Receipt not found.</Text>;
  }

  const isOwner = user && receipt.owner === user.uid;

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>{receipt.receiptTitle}</Text>
      <View style={styles.imageSection}>
        {receipt.imageUrls && receipt.imageUrls.length > 0 && (
          <Image
            source={{ uri: `${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipt-images/${receipt.owner}/${receipt.imageUrls[0].split('/').pop()}` }} 
            style={styles.receiptImage}
          />
        )}
      </View>
      <View style={styles.detailsSection}>
        <Text>Owner: {receipt.ownerInfo.displayName}</Text>
        <Text>Created: {new Date(receipt.createdDate._seconds * 1000).toLocaleDateString()}</Text>

        <Text style={styles.sectionTitle}>Items</Text>
        {receipt.items.map((item, index) => (
          <TouchableOpacity
            key={index}
            style={[
              styles.item,
              item.status === 'pending' && styles.itemPending,
              item.status === 'confirmed' && styles.itemConfirmed,
            ]}
            onPress={() => handleItemSelection(index)}
            disabled={item.status === 'pending' || item.status === 'confirmed'}
          >
            <Text>{selectedItems.includes(index) ? '✅' : '⬜️'} {item.name}: ${item.price.toFixed(2)}</Text>
            {item.status && (
              <Text style={styles.itemStatus}>
                {item.status === 'pending' ? 'Pending' : 'Confirmed'} by {receipt.participants.find(p => p.uid === item.requestedBy)?.displayName}
              </Text>
            )}
          </TouchableOpacity>
        ))}
        {selectedItems.length > 0 && (
          <Button title="Submit Selected Items" onPress={handleSubmitSelectedItems} />
        )}
        <Text>Tax: ${receipt.tax.toFixed(2)}</Text>
        <Text>Service Charge: ${receipt.serviceCharge.toFixed(2)}</Text>
        <Text style={styles.sectionTitle}>Participants</Text>
        {receipt.participants.map(participant => (
          <View key={participant.uid} style={styles.participant}>
            <Image source={{ uri: participant.photoURL || 'https://via.placeholder.com/40' }} style={styles.participantPhoto} />
            <Text>{participant.displayName}</Text>
          </View>
        ))}

      </View>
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
    imageSection: {
        marginBottom: 20,
    },
    receiptImage: {
        width: '100%',
        height: 200,
        resizeMode: 'contain',
    },
    detailsSection: {},
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginTop: 20,
        marginBottom: 10,
    },
    item: {
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#ccc',
    },
    itemPending: {
        backgroundColor: '#f0e68c',
    },
    itemConfirmed: {
        backgroundColor: '#90ee90',
    },
    itemStatus: {
        fontStyle: 'italic',
        color: '#666',
    },
    participant: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    participantPhoto: {
        width: 40,
        height: 40,
        borderRadius: 20,
        marginRight: 10,
    },
    errorMessage: {
        color: 'red',
        textAlign: 'center',
    },
});

export default ReceiptDetailPage;