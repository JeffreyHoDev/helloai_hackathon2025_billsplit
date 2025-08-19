import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, Button, FlatList, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { getAuth } from 'firebase/auth';
import { auth } from '../../config/firebase';
import { useRouter } from 'expo-router';

const SearchUsersPage = () => {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [error, setError] = useState(null);
  const [outgoingPendingRequests, setOutgoingPendingRequests] = useState([]); // Needed for pending status

  const fetchOutgoingRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const outgoingRequestsResponse = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends/outgoing-requests`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!outgoingRequestsResponse.ok) throw new Error('Failed to fetch outgoing friend requests.');
      const outgoingRequestsData = await outgoingRequestsResponse.json();
      setOutgoingPendingRequests(outgoingRequestsData.map(req => req.targetUid));
    } catch (err) {
      console.error('Error fetching outgoing requests:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    fetchOutgoingRequests();
  }, [fetchOutgoingRequests]);

  const handleSearch = async () => {
    if (!searchTerm.trim()) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/users/search?query=${encodeURIComponent(searchTerm)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to search users.');
      }
      const data = await response.json();
      setSearchResults(data);
    } catch (err) {
      console.error('Error searching users:', err);
      setError(err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleAddFriend = async (targetUid) => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ targetUid }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to send friend request.');
      }
      alert('Friend request sent!');
      fetchOutgoingRequests(); // Refresh outgoing requests
    } catch (err) {
      console.error('Error adding friend:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderUserItem = ({ item }) => (
    <View style={styles.userItem}>
      <View style={styles.userInfo}>
        <Image
          source={{ uri: item.photoURL || 'https://via.placeholder.com/30' }}
          style={styles.userProfilePicture}
        />
        <Text style={styles.userName}>{item.displayName || item.username}</Text>
        {item.email && <Text style={styles.userEmail}> ({item.email})</Text>}
      </View>
      <View style={styles.userActions}>
        {outgoingPendingRequests.includes(item.uid) ? (
          <Text style={styles.pendingButton}>Pending</Text>
        ) : (
          <Button title="Add Friend" onPress={() => handleAddFriend(item.uid)} disabled={loading} />
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Search Users</Text>

      {error && <Text style={styles.errorMessage}>{error}</Text>}

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by email or username"
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
        <Button title="Search" onPress={handleSearch} disabled={searchLoading} />
      </View>

      {searchLoading ? (
        <ActivityIndicator size="large" color="#0000ff" />
      ) : (
        <FlatList
          data={searchResults}
          renderItem={renderUserItem}
          keyExtractor={(item) => item.uid}
          ListEmptyComponent={searchTerm.trim() && !searchLoading ? <Text>No users found.</Text> : null}
          style={styles.flatList}
          contentContainerStyle={styles.flatListContent}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  errorMessage: {
    color: 'red',
    marginBottom: 10,
    textAlign: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 8,
    marginRight: 10,
    borderRadius: 5,
  },
  userItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userProfilePicture: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 10,
  },
  userName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  userEmail: {
    fontSize: 14,
    color: '#666',
  },
  userActions: {
    flexDirection: 'row',
    gap: 5,
  },
  pendingButton: {
    color: 'orange',
    fontWeight: 'bold',
  },
  flatList: {
    flex: 1,
    minHeight: 50,
  },
  flatListContent: {
    flexGrow: 1,
  },
});

export default SearchUsersPage;