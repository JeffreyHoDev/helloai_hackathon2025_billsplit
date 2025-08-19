import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { auth } from '../../config/firebase';

const DashboardPage = () => {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [loadingReceipts, setLoadingReceipts] = useState(true);
  const [receiptsError, setReceiptsError] = useState(null);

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

  useEffect(() => {
    const fetchReceipts = async () => {
      if (!user) return;

      setLoadingReceipts(true);
      setReceiptsError(null);
      try {
        const idToken = await user.getIdToken();
        const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipts`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) {
          throw new Error('Failed to fetch receipts.');
        }
        const data = await response.json();
        setReceipts(data.receipts);
      } catch (err) {
        console.error('Error fetching receipts:', err);
        setReceiptsError(err.message);
      } finally {
        setLoadingReceipts(false);
      }
    };

    fetchReceipts();
  }, [user]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace('/login');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const renderReceipt = ({ item }) => (
    <TouchableOpacity style={styles.receiptCard} onPress={() => router.push(`/receipt/${item.id}`)}>
      <Image
        style={styles.receiptImage}
        source={{
          uri:
            item.imageUrls && item.imageUrls.length > 0
              ? `${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/receipt-images/${item.owner}/${item.imageUrls[0].split('/').pop()}`
              : 'https://via.placeholder.com/180x180?text=No+Image',
        }}
      />
      <View style={styles.cardContent}>
        <Text style={styles.cardTitle}>{item.receiptTitle}</Text>
        <Text style={styles.cardDetail}>Total Items: {item.items.length}</Text>
        <View style={styles.cardFooter}>
          <Text>Created: {new Date(item.createdDate._seconds * 1000).toLocaleDateString()}</Text>
          <Text>By: {item.uploadedBy}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (!user) {
    return <ActivityIndicator size="large" color="#0000ff" />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Receipts</Text>
        <View style={styles.headerButtons}>
            <Button title="Friends" onPress={() => router.push('/friends')} />
            <Button title="Profile" onPress={() => router.push('/profile')} />
            <Button title="Logout" onPress={handleLogout} />
        </View>
      </View>

      {loadingReceipts ? (
        <ActivityIndicator size="large" color="#0000ff" />
      ) : receiptsError ? (
        <Text style={styles.errorMessage}>Error: {receiptsError}</Text>
      ) : receipts.length === 0 ? (
        <Text>No receipts found. Upload one!</Text>
      ) : (
        <FlatList
          data={receipts}
          renderItem={renderReceipt}
          keyExtractor={(item) => item.id}
          style={styles.receiptGrid}
        />
      )}

      <TouchableOpacity style={styles.uploadButton} onPress={() => router.push('/upload')}>
        <Text style={styles.uploadButtonText}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 10,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
    },
    headerButtons: {
        flexDirection: 'row',
    },
    receiptGrid: {
        flex: 1,
    },
    receiptCard: {
        backgroundColor: '#fff',
        borderRadius: 10,
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 2,
        elevation: 2,
    },
    receiptImage: {
        width: '100%',
        height: 180,
        borderTopLeftRadius: 10,
        borderTopRightRadius: 10,
    },
    cardContent: {
        padding: 10,
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    cardDetail: {
        fontSize: 14,
        color: '#666',
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
    },
    errorMessage: {
        color: 'red',
        textAlign: 'center',
    },
    uploadButton: {
        position: 'absolute',
        bottom: 20,
        right: 20,
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#007bff',
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 5,
    },
    uploadButtonText: {
        color: '#fff',
        fontSize: 30,
        lineHeight: 30,
    },
});

export default DashboardPage;