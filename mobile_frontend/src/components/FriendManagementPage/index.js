import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, Button, FlatList, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { getAuth } from 'firebase/auth';
import { auth } from '../../config/firebase';
import { useRouter } from 'expo-router';

const FriendManagementPage = () => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('friends'); // 'friends', 'requests'
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchFriendsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('User not authenticated.');
      }
      const idToken = await user.getIdToken();

      const friendsResponse = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!friendsResponse.ok) throw new Error('Failed to fetch friends.');
      const friendsData = await friendsResponse.json();
      setFriends(friendsData);

      const requestsResponse = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends/requests`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!requestsResponse.ok) throw new Error('Failed to fetch friend requests.');
      const requestsData = await requestsResponse.json();
      setFriendRequests(requestsData);

    } catch (err) {
      console.error('Error fetching friends data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    fetchFriendsData();
  }, [fetchFriendsData]);

  const handleAcceptFriend = async (friendshipId) => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ friendshipId }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to accept friend request.');
      }
      alert('Friend request accepted!');
      fetchFriendsData();
    } catch (err) {
      console.error('Error accepting friend:', err);
      setError(err.message);
    }
  };

  const handleRejectFriend = async (friendshipId) => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_HOST}/api/friends/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ friendshipId }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to reject friend request.');
      }
      alert('Friend request rejected!');
      fetchFriendsData();
    } catch (err) {
      console.error('Error rejecting friend:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderUserItem = ({ item, isRequest = false }) => (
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
        {isRequest ? (
          <>
            <Button title="Accept" onPress={() => handleAcceptFriend(item.id)} />
            <Button title="Reject" onPress={() => handleRejectFriend(item.id)} />
          </>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.modalTitle}>Friend Management</Text>

      <View style={styles.tabs}>
        <Button title="Your Friends" onPress={() => setActiveTab('friends')} />
        <Button title="Friend Requests" onPress={() => setActiveTab('requests')} />
      </View>

      {activeTab === 'friends' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Friends</Text>
          {error && <Text style={styles.errorMessage}>{error}</Text>}
          {loading && <ActivityIndicator size="large" color="#0000ff" />}
          {friends.length === 0 && !loading && <Text>No friends yet.</Text>}
          <FlatList
            data={friends}
            renderItem={({ item }) => renderUserItem({ item })} 
            keyExtractor={(item) => item.uid}
            style={styles.flatList} 
            contentContainerStyle={styles.flatListContent} 
          />
        </View>
      )}

      {activeTab === 'requests' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Friend Requests</Text>
          {error && <Text style={styles.errorMessage}>{error}</Text>}
          {loading && <ActivityIndicator size="large" color="#0000ff" />}
          {friendRequests.length === 0 && !loading && <Text>No pending friend requests.</Text>}
          <FlatList
            data={friendRequests}
            renderItem={({ item }) => renderUserItem({ item, isRequest: true })} 
            keyExtractor={(item) => item.id}
            style={styles.flatList} 
            contentContainerStyle={styles.flatListContent} 
          />
        </View>
      )}

      <TouchableOpacity style={styles.searchFab} onPress={() => router.push('/search-users')}>
        <Text style={styles.searchFabText}>🔍</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 15,
  },
  section: {
    flex: 1, 
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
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
  searchFab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#28a745', 
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
  },
  searchFabText: {
    color: '#fff',
    fontSize: 30,
    lineHeight: 30,
  },
});

export default FriendManagementPage;