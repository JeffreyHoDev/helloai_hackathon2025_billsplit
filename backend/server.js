const express = require('express');
const admin = require('firebase-admin');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 8080;
const multer = require('multer');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { Storage } = require('@google-cloud/storage'); // Import Google Cloud Storage
require('dotenv').config();

const GCS_BUCKET_NAME = process.env.GCS_BUCKET_NAME; // Get bucket name from environment variables

// Initialize Google Cloud Storage
const storageClient = new Storage();

// Initialize Firebase Admin SDK

// Assumes Application Default Credentials are set up
admin.initializeApp();

const db = admin.firestore();

const corsOptions = {
  // Allow all origins for simplicity during development on localhost
  // In production, you should specify the exact domain of your frontend
  origin: ['https://billsplit-frontend-945869404169.asia-southeast1.run.app', 'http://localhost:8081'], 
  optionsSuccessStatus: 200 // Some legacy browsers (IE11, various SmartTVs) choke on 204
};


// Enable CORS for all routes
app.use(cors(corsOptions));

// Middleware to parse JSON requests
app.use(express.json());
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);


// Helper function to ensure user data exists in Firestore
const ensureUserInFirestore = async (uid, email, displayName, photoURL) => {
  const userRef = db.collection('users').doc(uid);
  const now = admin.firestore.FieldValue.serverTimestamp();

  const userData = {
    uid: uid,
    email: email || null,
    email_in_lowercase: email ? email.toLowerCase() : null,
    displayName: displayName || null,
    username: displayName || email || `user_${uid.substring(0, 8)}`, // Basic fallback username
    username_in_lowercase: (displayName || email || `user_${uid.substring(0, 8)}`).toLowerCase(),
    photoURL: photoURL || null, // Added photoURL
    updatedAt: now,
  };

  // Check if user document exists
  const userDoc = await userRef.get();

  if (!userDoc.exists) {
    // If document doesn't exist, set it with createdAt
    userData.createdAt = now;
    await userRef.set(userData);
  } else {
    // If document exists, update it with new data (displayName, username, etc.)
    // Use merge: true to only update specified fields without overwriting the whole document
    await userRef.update(userData);
  }

  // Return the latest data from Firestore
  const updatedUserDoc = await userRef.get();
  return updatedUserDoc.data();
};

// Middleware to verify Firebase ID Token
const verifyToken = async (req, res, next) => {
  const idToken = req.headers.authorization?.split('Bearer ')[1];

  if (!idToken) {
    return res.status(403).send('Unauthorized: No token provided.');
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(403).send('Unauthorized: Invalid token.');
  }
};

// Endpoint to verify ID token and ensure user data in Firestore
// This will be used after frontend login (email/password or Google)
app.post('/api/verify-token', verifyToken, async (req, res) => {
  try {
    const { uid, email, name, picture } = req.user; // 'picture' is photoURL from decoded token
    const userData = await ensureUserInFirestore(uid, email, name, picture); // Pass picture
    res.status(200).json({ message: 'Token verified and user data ensured', user: userData });
  } catch (error) {
    console.error('Error in /api/verify-token:', error);
    res.status(500).send('Internal server error.');
  }
});

// Endpoint to get current user's full details from Firestore
app.get('/api/user/me', verifyToken, async (req, res) => {
  try {
    const userRef = db.collection('users').doc(req.user.uid);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ message: 'User not found in Firestore.' });
    }

    res.status(200).json(userDoc.data());
  } catch (error) {
    console.error('Error fetching user details:', error);
    res.status(500).send('Error fetching user details.');
  }
});

// Basic protected route example (already existed)
app.get('/api/user-profile', verifyToken, async (req, res) => {
  try {
    const userRecord = await admin.auth().getUser(req.user.uid);
    res.status(200).json({ uid: userRecord.uid, email: userRecord.email, displayName: userRecord.displayName });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).send('Error fetching user profile.');
  }
});

// Endpoint to search for users by email or username
app.get('/api/users/search', verifyToken, async (req, res) => {
  const { query } = req.query;
  const currentUserUid = req.user.uid;

  if (!query) {
    return res.status(400).send('Search query is required.');
  }

  const lowercaseQuery = query.toLowerCase();
  console.log(`Backend: Searching for query: ${lowercaseQuery}`); // Debug log

  try {
    const usersRef = db.collection('users');
    let users = [];

    // Search by email (starts with)
    const emailSnapshot = await usersRef
      .where('email_in_lowercase', '>=', lowercaseQuery)
      .where('email_in_lowercase', '<=', lowercaseQuery + '\uf8ff')
      .get();
    console.log(`Backend: Email search found ${emailSnapshot.size} documents.`); // Debug log
    emailSnapshot.forEach(doc => {
      console.log(`Backend: Email match: ${doc.id} ->`, doc.data()); // Debug log
      users.push(doc.data());
    });

    // Search by username (starts with)
    const usernameSnapshot = await usersRef
      .where('username_in_lowercase', '>=', lowercaseQuery)
      .where('username_in_lowercase', '<=', lowercaseQuery + '\uf8ff')
      .get();
    console.log(`Backend: Username search found ${usernameSnapshot.size} documents.`); // Debug log
    usernameSnapshot.forEach(doc => {
      console.log(`Backend: Username match: ${doc.id} ->`, doc.data()); // Debug log
      // Avoid duplicates if email and username are the same
      if (!users.some(user => user.uid === doc.data().uid)) {
        users.push(doc.data());
      }
    });

    // Get the current user's friends to filter them out from the search
    const friendshipsSnapshot = await db.collection('friendships')
      .where('members', 'array-contains', currentUserUid)
      .where('status', '==', 'confirmed')
      .get();

    const friendUids = new Set();
    friendshipsSnapshot.forEach(doc => {
      const friendshipData = doc.data();
      const friendUid = friendshipData.members.find(uid => uid !== currentUserUid);
      if (friendUid) {
        friendUids.add(friendUid);
      }
    });

    // Filter out the current user and existing friends from search results
    const filteredUsers = users.filter(user =>
      user.uid !== currentUserUid && !friendUids.has(user.uid)
    );

    res.status(200).json(filteredUsers);
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).send('Error searching users.');
  }
});

// Helper function to get a consistent pair of UIDs for friendship document ID
const getFriendshipMembers = (uid1, uid2) => {
  return uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
};

// Endpoint to send a friend request
app.post('/api/friends/add', verifyToken, async (req, res) => {
  const { targetUid } = req.body;
  const senderUid = req.user.uid;

  if (!targetUid) {
    return res.status(400).json({ message: 'Target user ID is required.' });
  }

  if (senderUid === targetUid) {
    return res.status(400).json({ message: 'Cannot send friend request to yourself.' });
  }

  try {
    const friendshipsRef = db.collection('friendships');
    const members = getFriendshipMembers(senderUid, targetUid);

    

    // Create a new pending friendship document
    await friendshipsRef.add({
      members: members,
      status: 'pending',
      initiatedBy: senderUid, // Re-added initiatedBy
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(200).json({ message: 'Friend request sent successfully.' });
  } catch (error) {
    console.error('Error sending friend request:', error);
    res.status(500).json({ message: 'Error sending friend request.' });
  }
});

// Endpoint to accept a friend request
app.post('/api/friends/accept', verifyToken, async (req, res) => {
  const { friendshipId } = req.body;
  const receiverUid = req.user.uid;

  if (!friendshipId) {
    return res.status(400).json({ message: 'Friendship ID is required.' });
  }

  try {
    const friendshipsRef = db.collection('friendships');
    const friendshipDocRef = friendshipsRef.doc(friendshipId);

    await db.runTransaction(async (transaction) => {
      const friendshipDoc = await transaction.get(friendshipDocRef); // Read

      if (!friendshipDoc.exists) {
        throw new Error('Friendship document not found.');
      }

      const friendshipData = friendshipDoc.data();
      // Ensure the current user is the receiver and the status is pending
      if (!friendshipData.members.includes(receiverUid) || friendshipData.status !== 'pending') {
        throw new Error('Invalid friend request or not authorized to accept.');
      }

      // Update the status to confirmed (Write)
      transaction.update(friendshipDocRef, {
        status: 'confirmed',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    res.status(200).json({ message: 'Friend request accepted successfully.' });
  } catch (error) {
    console.error('Error accepting friend request:', error);
    res.status(500).json({ message: error.message || 'Error accepting friend request.' });
  }
});

// Endpoint to reject a friend request
app.post('/api/friends/reject', verifyToken, async (req, res) => {
  const { friendshipId } = req.body;
  const receiverUid = req.user.uid;

  if (!friendshipId) {
    return res.status(400).json({ message: 'Friendship ID is required.' });
  }

  try {
    const friendshipsRef = db.collection('friendships');
    const friendshipDocRef = friendshipsRef.doc(friendshipId);

    await db.runTransaction(async (transaction) => {
      const friendshipDoc = await transaction.get(friendshipDocRef); // Read

      if (!friendshipDoc.exists) {
        throw new Error('Friendship document not found.');
      }

      const friendshipData = friendshipDoc.data();
      // Ensure the current user is the receiver and the status is pending
      if (!friendshipData.members.includes(receiverUid) || friendshipData.status !== 'pending') {
        throw new Error('Invalid friend request or not authorized to reject.');
      }

      // Instead of marking as rejected, delete the request document
      transaction.delete(friendshipDocRef);
    });

    res.status(200).json({ message: 'Friend request rejected successfully.' });
  } catch (error) {
    console.error('Error rejecting friend request:', error);
    res.status(500).json({ message: error.message || 'Error rejecting friend request.' });
  }
});

// Endpoint to get incoming friend requests
app.get('/api/friends/requests', verifyToken, async (req, res) => {
  const userId = req.user.uid;

  try {
    const requestsSnapshot = await db.collection('friendships')
      .where('members', 'array-contains', userId)
      .where('status', '==', 'pending')
      .get();

    const requests = [];
    for (const doc of requestsSnapshot.docs) {
      const requestData = doc.data();
      // Ensure the request is actually *for* the current user (i.e., they are the receiver)
      if (requestData.initiatedBy !== userId) { // Re-added initiatedBy check
        const senderUid = requestData.initiatedBy;
        const senderUserDoc = await db.collection('users').doc(senderUid).get();
        if (senderUserDoc.exists) {
          requests.push({ id: doc.id, ...senderUserDoc.data() }); // Return sender's user data and friendship ID
        }
      }
    }

    res.status(200).json(requests);
  } catch (error) {
    console.error('Error fetching friend requests:', error);
    res.status(500).json({ message: 'Error fetching friend requests.' });
  }
});

// Endpoint to get accepted friends list
app.get('/api/friends', verifyToken, async (req, res) => {
  const userId = req.user.uid;

  try {
    const friendshipsSnapshot = await db.collection('friendships')
      .where('members', 'array-contains', userId)
      .where('status', '==', 'confirmed')
      .get();

    const friends = [];
    for (const doc of friendshipsSnapshot.docs) {
      const friendshipData = doc.data();
      // Determine the other user in the friendship
      const friendUid = friendshipData.members.find(memberUid => memberUid !== userId);
      if (friendUid) {
        const friendUserDoc = await db.collection('users').doc(friendUid).get();
        if (friendUserDoc.exists) {
          friends.push({ id: doc.id, ...friendUserDoc.data() }); // Return friend's user data and friendship ID
        }
      }
    }

    res.status(200).json(friends);
  } catch (error) {
    console.error('Error fetching friends list:', error);
    res.status(500).json({ message: 'Error fetching friends list.' });
  }
});

// New endpoint to get outgoing pending friend requests
app.get('/api/friends/outgoing-requests', verifyToken, async (req, res) => {
  const userId = req.user.uid;

  try {
    const outgoingRequestsSnapshot = await db.collection('friendships')
      .where('initiatedBy', '==', userId)
      .where('status', '==', 'pending')
      .get();

    const outgoingRequests = [];
    for (const doc of outgoingRequestsSnapshot.docs) {
      const requestData = doc.data();
      const targetUid = requestData.members.find(memberUid => memberUid !== userId);
      if (targetUid) {
        outgoingRequests.push({
          friendshipId: doc.id,
          targetUid: targetUid,
        });
      }
    }

    res.status(200).json(outgoingRequests);
  } catch (error) {
    console.error('Error fetching outgoing friend requests:', error);
    res.status(500).json({ message: 'Error fetching outgoing friend requests.' });
  }
});

// Endpoint to upload a profile picture
app.post('/api/user/profile-picture', verifyToken, upload.single('profilePicture'), async (req, res) => {
  const { uid } = req.user;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ message: 'No file uploaded.' });
  }

  if (!GCS_BUCKET_NAME) {
    console.error('GCS_BUCKET_NAME is not defined in environment variables.');
    return res.status(500).json({ message: 'Google Cloud Storage bucket name is not configured.' });
  }

  const uniqueFileName = `${Date.now()}-${file.originalname}`;
  const filePath = `profile_img/${uid}/${uniqueFileName}`;
  const blob = storageClient.bucket(GCS_BUCKET_NAME).file(filePath);
  const blobStream = blob.createWriteStream({
    resumable: false,
    contentType: file.mimetype,
  });

  blobStream.on('error', (err) => {
    console.error('Error uploading to GCS:', err);
    res.status(500).json({ message: 'Failed to upload image.', error: err.message });
  });

  blobStream.on('finish', async () => {
    try {
      // The GCS URL is not public. We need to serve it via our backend.
      const backendFileUrl = `${req.protocol}://${req.get('host')}/api/profile-images/${uid}/${uniqueFileName}`;

      // Update user profile in Firebase Auth
      await admin.auth().updateUser(uid, {
        photoURL: backendFileUrl,
      });

      // Update user document in Firestore
      const userRef = db.collection('users').doc(uid);
      await userRef.update({
        photoURL: backendFileUrl,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      res.status(200).json({ message: 'Profile picture updated successfully.', photoURL: backendFileUrl });
    } catch (error) {
      console.error('Error updating user profile:', error);
      res.status(500).json({ message: 'Failed to update user profile.', error: error.message });
    }
  });

  blobStream.end(file.buffer);
});

// Endpoint to serve private profile images from GCS
app.get('/api/profile-images/:userId/:filename', async (req, res) => {
  try {
    const { userId, filename } = req.params;
    const filePath = `profile_img/${userId}/${filename}`;
    const file = storageClient.bucket(GCS_BUCKET_NAME).file(filePath);

    const [exists] = await file.exists();
    if (!exists) {
      return res.status(404).send('Image not found.');
    }

    const [metadata] = await file.getMetadata();
    res.set('Content-Type', metadata.contentType);
    file.createReadStream().pipe(res);
  } catch (error) {
    console.error('Error serving profile image:', error);
    res.status(500).send('Internal server error.');
  }
});

// Endpoint to upload a QR code image
app.post('/api/user/qr-code', verifyToken, upload.single('qrCode'), async (req, res) => {
  const { uid } = req.user;
  const file = req.file;

  if (!file) {
    return res.status(400).json({ message: 'No file uploaded.' });
  }

  if (!GCS_BUCKET_NAME) {
    console.error('GCS_BUCKET_NAME is not defined in environment variables.');
    return res.status(500).json({ message: 'Google Cloud Storage bucket name is not configured.' });
  }

  const uniqueFileName = `${Date.now()}-${file.originalname}`;
  const filePath = `qr_code_img/${uid}/${uniqueFileName}`;
  const blob = storageClient.bucket(GCS_BUCKET_NAME).file(filePath);
  const blobStream = blob.createWriteStream({
    resumable: false,
    contentType: file.mimetype,
  });

  blobStream.on('error', (err) => {
    console.error('Error uploading QR code to GCS:', err);
    res.status(500).json({ message: 'Failed to upload QR code.', error: err.message });
  });

  blobStream.on('finish', async () => {
    try {
      // The GCS URL is not public. We need to serve it via our backend.
      const backendFileUrl = `${req.protocol}://${req.get('host')}/api/qr-code-images/${uid}/${uniqueFileName}`;

      // Update user document in Firestore with the QR code URL
      const userRef = db.collection('users').doc(uid);
      await userRef.update({
        qrCodeURL: backendFileUrl,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      res.status(200).json({ message: 'QR code updated successfully.', qrCodeURL: backendFileUrl });
    } catch (error) {
      console.error('Error updating user profile with QR code:', error);
      res.status(500).json({ message: 'Failed to update user profile with QR code.', error: error.message });
    }
  });

  blobStream.end(file.buffer);
});

// Endpoint to serve private QR code images from GCS
app.get('/api/qr-code-images/:userId/:filename', async (req, res) => {
  try {
    const { userId, filename } = req.params;
    const filePath = `qr_code_img/${userId}/${filename}`;
    const file = storageClient.bucket(GCS_BUCKET_NAME).file(filePath);

    const [exists] = await file.exists();
    if (!exists) {
      return res.status(404).send('Image not found.');
    }

    const [metadata] = await file.getMetadata();
    res.set('Content-Type', metadata.contentType);
    file.createReadStream().pipe(res);
  } catch (error) {
    console.error('Error serving QR code image:', error);
    res.status(500).send('Internal server error.');
  }
});

// New endpoint to get receipts for the logged-in user
app.get('/api/receipts', verifyToken, async (req, res) => {
  try {
    const ownerUid = req.user.uid;
    const receiptsSnapshot = await db.collection('receipts')
      .where('participants', 'array-contains', ownerUid)
      .get();

    const receipts = [];
    for (const doc of receiptsSnapshot.docs) {
      const receiptData = doc.data();
      // Fetch owner's display name
      const ownerUserDoc = await db.collection('users').doc(receiptData.owner).get();
      let ownerDisplayName = 'Unknown User';
      if (ownerUserDoc.exists) {
        const ownerData = ownerUserDoc.data();
        ownerDisplayName = ownerData.displayName || ownerData.email;
      }
      receipts.push({ id: doc.id, ...receiptData, uploadedBy: ownerDisplayName });
    }

    res.status(200).json({ receipts });
  } catch (error) {
    console.error('Error fetching receipts:', error);
    res.status(500).json({ message: 'Failed to fetch receipts.', error: error.message });
  }
});

// New endpoint to get a single receipt by ID
app.get('/api/receipts/:receiptId', verifyToken, async (req, res) => {
  const { receiptId } = req.params;
  const currentUserId = req.user.uid;

  try {
    const receiptDoc = await db.collection('receipts').doc(receiptId).get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Ensure the current user is a participant of this receipt
    if (!receiptData.participants.includes(currentUserId)) {
      return res.status(403).json({ message: 'Unauthorized: You are not a participant of this receipt.' });
    }

    // Fetch owner's display name and photoURL
    const ownerUserDoc = await db.collection('users').doc(receiptData.owner).get();
    let ownerInfo = { uid: receiptData.owner, displayName: 'Unknown User', photoURL: null, qrCodeURL: null };
    if (ownerUserDoc.exists) {
      const ownerData = ownerUserDoc.data();
      ownerInfo.displayName = ownerData.displayName || ownerData.email;
      ownerInfo.photoURL = ownerData.photoURL || null;
      ownerInfo.qrCodeURL = ownerData.qrCodeURL || null;
    }

    // Fetch participant details (displayName and photoURL)
    const participantDetails = [];
    for (const participantUid of receiptData.participants) {
      const participantUserDoc = await db.collection('users').doc(participantUid).get();
      if (participantUserDoc.exists) {
        const pData = participantUserDoc.data();
        participantDetails.push({
          uid: pData.uid,
          displayName: pData.displayName || pData.email,
          email: pData.email || null, // Explicitly include email
          photoURL: pData.photoURL || null,
        });
      } else {
        participantDetails.push({ uid: participantUid, displayName: 'Unknown User', photoURL: null });
      }
    }

    res.status(200).json({
      receipt: {
        id: receiptDoc.id,
        ...receiptData,
        ownerInfo: ownerInfo, // Include owner's full info
        participants: participantDetails, // Include full participant details
      },
    });

  } catch (error) {
    console.error('Error fetching single receipt:', error);
    res.status(500).json({ message: 'Failed to fetch receipt.', error: error.message });
  }
});

// Endpoint to update a specific item in a receipt
app.put('/api/receipts/:receiptId/items/:itemIndex', verifyToken, async (req, res) => {
  const { receiptId, itemIndex } = req.params;
  const { name, price } = req.body;
  const currentUserId = req.user.uid;

  if (name === undefined || price === undefined) {
    return res.status(400).json({ message: 'Item name and price are required.' });
  }

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is the owner of the receipt
    if (receiptData.owner !== currentUserId) {
      return res.status(403).json({ message: 'Unauthorized: Only the receipt owner can edit items.' });
    }

    const items = receiptData.items;

    if (itemIndex < 0 || itemIndex >= items.length) {
      return res.status(400).json({ message: 'Invalid item index.' });
    }

    // Update the item
    items[itemIndex].name = name;
    items[itemIndex].price = parseFloat(price); // Ensure price is a number

    await receiptRef.update({ items: items });

    res.status(200).json({ message: 'Item updated successfully.' });
  } catch (error) {
    console.error('Error updating item:', error);
    res.status(500).json({ message: 'Failed to update item.', error: error.message });
  }
});

// Endpoint to claim/unclaim a specific item in a receipt
app.post('/api/receipts/:receiptId/items/:itemIndex/claim', verifyToken, async (req, res) => {
  const { receiptId, itemIndex } = req.params;
  const { claim } = req.body;
  const currentUserId = req.user.uid;

  if (typeof claim !== 'boolean') {
    return res.status(400).json({ message: 'Claim status (boolean) is required.' });
  }

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is a participant of the receipt
    if (!receiptData.participants.includes(currentUserId)) {
      return res.status(403).json({ message: 'Unauthorized: You are not a participant of this receipt.' });
    }

    const items = receiptData.items;

    if (itemIndex < 0 || itemIndex >= items.length) {
      return res.status(400).json({ message: 'Invalid item index.' });
    }

    // Update the item's claimedBy status
    if (claim) {
      // Only claim if not already claimed by someone else
      if (items[itemIndex].claimedBy && items[itemIndex].claimedBy !== currentUserId) {
        return res.status(409).json({ message: 'Item already claimed by another user.' });
      }
      items[itemIndex].claimedBy = currentUserId;
    } else {
      // Only unclaim if claimed by the current user
      if (items[itemIndex].claimedBy && items[itemIndex].claimedBy !== currentUserId) {
        return res.status(403).json({ message: 'Unauthorized: You can only unclaim items you have claimed.' });
      }
      items[itemIndex].claimedBy = null;
    }

    await receiptRef.update({ items: items });

    res.status(200).json({ message: 'Item claim status updated successfully.' });
  } catch (error) {
    console.error('Error updating item claim status:', error);
    res.status(500).json({ message: 'Failed to update item claim status.', error: error.message });
  }
});

// Endpoint to update participants of a receipt
app.put('/api/receipts/:receiptId/participants', verifyToken, async (req, res) => {
  const { receiptId } = req.params;
  const { participantUids } = req.body;
  const currentUserId = req.user.uid;

  if (!Array.isArray(participantUids)) {
    return res.status(400).json({ message: 'participantUids must be an array.' });
  }

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is the owner of the receipt
    if (receiptData.owner !== currentUserId) {
      return res.status(403).json({ message: 'Unauthorized: Only the receipt owner can manage participants.' });
    }

    // Update the participants array
    await receiptRef.update({ participants: participantUids });

    res.status(200).json({ message: 'Participants updated successfully.' });
  } catch (error) {
    console.error('Error updating participants:', error);
    res.status(500).json({ message: 'Failed to update participants.', error: error.message });
  }
});

// Endpoint to remove a participant from a receipt
app.delete('/api/receipts/:receiptId/participants/:participantUid', verifyToken, async (req, res) => {
  const { receiptId, participantUid } = req.params;
  const currentUserId = req.user.uid;

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is the owner of the receipt
    if (receiptData.owner !== currentUserId) {
      return res.status(403).json({ message: 'Unauthorized: Only the receipt owner can remove participants.' });
    }

    // Ensure the participant to be removed is not the owner of the receipt
    if (receiptData.owner === participantUid) {
      return res.status(400).json({ message: 'Cannot remove the receipt owner as a participant.' });
    }

    // Filter out the participant to be removed
    const updatedParticipants = receiptData.participants.filter(uid => uid !== participantUid);

    // Check if the participant was actually in the list
    if (updatedParticipants.length === receiptData.participants.length) {
      return res.status(404).json({ message: 'Participant not found in this receipt.' });
    }

    // Update the participants array in Firestore
    await receiptRef.update({ participants: updatedParticipants });

    res.status(200).json({ message: 'Participant removed successfully.' });
  } catch (error) {
    console.error('Error removing participant:', error);
    res.status(500).json({ message: 'Failed to remove participant.', error: error.message });
  }
});

// Endpoint to add a participant to a receipt
app.post('/api/receipts/:receiptId/participants', verifyToken, async (req, res) => {
  const { receiptId } = req.params;
  const { participantUid } = req.body;
  const currentUserId = req.user.uid;

  if (!participantUid) {
    return res.status(400).json({ message: 'Participant UID is required.' });
  }

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is the owner of the receipt
    if (receiptData.owner !== currentUserId) {
      return res.status(403).json({ message: 'Unauthorized: Only the receipt owner can add participants.' });
    }

    // Check if the participant is already in the list
    if (receiptData.participants.includes(participantUid)) {
      return res.status(409).json({ message: 'Participant already exists in this receipt.' });
    }

    // Add the new participant to the array
    const updatedParticipants = [...receiptData.participants, participantUid];

    // Update the participants array in Firestore
    await receiptRef.update({ participants: updatedParticipants });

    res.status(200).json({ message: 'Participant added successfully.' });
  } catch (error) {
    console.error('Error adding participant:', error);
    res.status(500).json({ message: 'Failed to add participant.', error: error.message });
  }
});

// Endpoint to request payment for selected items
app.post('/api/receipts/:receiptId/items/request-payment', verifyToken, async (req, res) => {
  const { receiptId } = req.params;
  const { itemIndices, requestingUserUid } = req.body;
  const currentUserId = req.user.uid;

  if (!Array.isArray(itemIndices) || itemIndices.length === 0 || !requestingUserUid) {
    return res.status(400).json({ message: 'Item indices and requesting user UID are required.' });
  }

  // Ensure the requestingUserUid matches the current authenticated user
  if (requestingUserUid !== currentUserId) {
    return res.status(403).json({ message: 'Unauthorized: Requesting user UID does not match authenticated user.' });
  }

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Ensure the current user is a participant of this receipt
    if (!receiptData.participants.includes(currentUserId)) {
      return res.status(403).json({ message: 'Unauthorized: You are not a participant of this receipt.' });
    }

    const items = [...receiptData.items]; // Create a mutable copy

    for (const index of itemIndices) {
      if (index < 0 || index >= items.length) {
        return res.status(400).json({ message: `Invalid item index: ${index}.` });
      }
      // Only update if not already confirmed
      if (items[index].status !== 'confirmed') {
        items[index].status = 'pending';
        items[index].requestedBy = requestingUserUid;
      }
    }

    await receiptRef.update({ items: items });

    res.status(200).json({ message: 'Item payment requests submitted successfully.' });
  } catch (error) {
    console.error('Error submitting item payment requests:', error);
    res.status(500).json({ message: 'Failed to submit item payment requests.', error: error.message });
  }
});

// Endpoint for owner to confirm payment for an item
app.post('/api/receipts/:receiptId/items/:itemIndex/confirm-payment', verifyToken, async (req, res) => {
  const { receiptId, itemIndex } = req.params;
  const currentUserId = req.user.uid;

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);
    const receiptDoc = await receiptRef.get();

    if (!receiptDoc.exists) {
      return res.status(404).json({ message: 'Receipt not found.' });
    }

    const receiptData = receiptDoc.data();

    // Check if the current user is the owner of the receipt
    if (receiptData.owner !== currentUserId) {
      return res.status(403).json({ message: 'Unauthorized: Only the receipt owner can confirm payments.' });
    }

    const items = [...receiptData.items]; // Create a mutable copy

    if (itemIndex < 0 || itemIndex >= items.length) {
      return res.status(400).json({ message: 'Invalid item index.' });
    }

    // Only confirm if the item is currently pending
    if (items[itemIndex].status === 'pending') {
      items[itemIndex].status = 'confirmed';
      // Optionally, you might want to store who confirmed it, or clear requestedBy
      // items[itemIndex].confirmedBy = currentUserId;
    } else {
      return res.status(400).json({ message: 'Item is not in a pending state to be confirmed.' });
    }

    await receiptRef.update({ items: items });

    res.status(200).json({ message: 'Item payment confirmed successfully.' });
  } catch (error) {
    console.error('Error confirming item payment:', error);
    res.status(500).json({ message: 'Failed to confirm item payment.', error: error.message });
  }
});

// Endpoint for user to cancel their own pending item request
app.post('/api/receipts/:receiptId/items/:itemIndex/cancel-request', verifyToken, async (req, res) => {
  const { receiptId, itemIndex } = req.params;
  const currentUserId = req.user.uid;

  try {
    const receiptRef = db.collection('receipts').doc(receiptId);

    await db.runTransaction(async (transaction) => {
      const receiptDoc = await transaction.get(receiptRef);

      if (!receiptDoc.exists) {
        throw new Error('Receipt not found.');
      }

      const receiptData = receiptDoc.data();
      const items = [...receiptData.items];

      if (itemIndex < 0 || itemIndex >= items.length) {
        throw new Error('Invalid item index.');
      }

      const itemToCancel = items[itemIndex];

      if (itemToCancel.status !== 'pending' || itemToCancel.requestedBy !== currentUserId) {
        throw new Error('Unauthorized: You can only cancel your own pending requests.');
      }

      // Revert the item's status by setting fields to null
      itemToCancel.status = null;
      itemToCancel.requestedBy = null;

      transaction.update(receiptRef, { items: items });
    });

    res.status(200).json({ message: 'Item request cancelled successfully.' });
  } catch (error) {
    console.error('Error cancelling item request:', error);
    res.status(500).json({ message: error.message || 'Failed to cancel item request.' });
  }
});

// Endpoint to serve private GCS images
app.get('/api/receipt-images/:ownerUid/:filename', async (req, res) => {
  try {
    const { ownerUid, filename } = req.params;

    if (!GCS_BUCKET_NAME) {
      return res.status(500).json({ message: 'Google Cloud Storage bucket name is not configured.' });
    }

    const filePath = `receipts/${ownerUid}/${filename}`;
    const file = storageClient.bucket(GCS_BUCKET_NAME).file(filePath);

    const [metadata] = await file.getMetadata();
    const contentType = metadata.contentType || 'application/octet-stream';

    res.set('Content-Type', contentType);
    res.set('Content-Disposition', `inline; filename="${filename}"`);

    

    file.createReadStream()
      .on('error', (err) => {
        console.error('Error streaming file from GCS:', err);
        res.status(500).json({ message: 'Failed to retrieve image.', error: err.message });
      })
      .pipe(res);

  } catch (error) {
    console.error('Error serving image:', error);
    if (error.code === 404) {
      res.status(404).json({ message: 'Image not found.' });
    } else {
      res.status(500).json({ message: 'Failed to serve image.', error: error.message });
    }
  }
});

app.post('/api/process-receipts', upload.array('receipts', 5), async (req, res) => {
    if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No receipts uploaded.' });
    }

    const receiptResults = [];
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-latest" });

    try {
        for (const file of req.files) {
            const prompt = `Analyze this receipt image. List the items, their prices, and any tax or service charges. You might notice some image might have cost reduction for certain item, or it might have certain item that buy 2 give discount which they will mentioned inside the receipt, so be aware of the price reduce (might see minus sign to indicate that), you can take their subtotal as reference. Return the result as a JSON object with 'items' as an array of objects, and 'charges' as an object containing 'tax' and 'service_charge' if present. If a field is not found, use null. Also provide a suggest title for the receipt. The JSON output follow exactly this format example:
                  {
                      "title": "Watsons Receipt",
                      "items": [
                          {
                              "name": "COLORISTA 2-WK PEACH",
                              "price": 16.9
                          },
                          {
                              "name": "COLORISTA 2-WK PINK",
                              "price": 16.9,
                              "discount": 8.9
                          },
                          {
                              "name": "COLORISTA 2-WK RED",
                              "price": 16.9
                          },
                          {
                              "name": "COLORISTA 2-WK BURGU",
                              "price": 16.9,
                              "discount": 8.9
                          }
                      ],
                      "charges": {
                          "tax": 3.24,
                          "service_charge": null
                      }
                  }
            `;

            const filePart = {
                inlineData: {
                    data: file.buffer.toString('base64'),
                    mimeType: file.mimetype,
                },
            };

            const result = await model.generateContent([prompt, filePart]);
            const responseText = result.response.text();
            
            // The model returns text, you need to parse it as JSON.
            // Be sure to handle cases where the output may not be perfect JSON.
            let parsedData;
            try {
                parsedData = JSON.parse(responseText.replace(/```json|```/g, '').trim());
            } catch (jsonError) {
                console.error("Failed to parse AI response to JSON:", jsonError);
                parsedData = { error: 'AI response was not a valid JSON string.', rawResponse: responseText };
            }
            
            receiptResults.push(parsedData);
        }

        res.status(200).json({ receipts: receiptResults });

    } catch (error) {
        console.error('Error processing receipts:', error);
        res.status(500).json({ error: 'Failed to process receipts.' });
    }
});

// New endpoint to save receipt data
app.post('/api/receipts', verifyToken, upload.fields([{ name: 'images', maxCount: 10 }, { name: 'receiptTitle' }, { name: 'items' }, { name: 'participants' }]), async (req, res) => {
  console.log('Received request to /api/receipts');
  console.log('req.body:', req.body);
  console.log('req.files:', req.files);
  try {
    const { receiptTitle, items, participants } = req.body;

    // Parse items and participants from JSON strings if they are sent as such
    const parsedItems = typeof items === 'string' ? JSON.parse(items) : items;
    const parsedParticipants = typeof participants === 'string' ? JSON.parse(participants) : participants;

    console.log('Parsed Items:', parsedItems);
    console.log('Is parsedItems an array?', Array.isArray(parsedItems));
    console.log('Parsed Participants:', parsedParticipants);
    console.log('Is parsedParticipants an array?', Array.isArray(parsedParticipants));

    const ownerUid = req.user.uid;
    console.log('req.user:', req.user);
    console.log('ownerUid:', ownerUid);
    console.log('req.user:', req.user);
    console.log('ownerUid:', ownerUid);

    if (!receiptTitle || !parsedItems || !Array.isArray(parsedItems) || parsedItems.length === 0 || !parsedParticipants || !Array.isArray(parsedParticipants) || parsedParticipants.length === 0) {
      return res.status(400).json({ message: 'Missing required fields: receiptTitle, items (array with at least one item), and participants (array with at least one participant) are required.' });
    }

    // Upload images to GCS
    const imageUrls = [];
    if (!GCS_BUCKET_NAME) {
      console.error('GCS_BUCKET_NAME is not defined in environment variables.');
      throw new Error('Google Cloud Storage bucket name is not configured.');
    }
    console.log(`Attempting to upload to GCS bucket: ${GCS_BUCKET_NAME}`);

    if (req.files && req.files.images && req.files.images.length > 0) {
      for (const file of req.files.images) {
        const uniqueFileName = `receipts/${ownerUid}/${Date.now()}-${file.originalname}`;
        const blob = storageClient.bucket(GCS_BUCKET_NAME).file(uniqueFileName);
        const blobStream = blob.createWriteStream({ resumable: false });

        await new Promise((resolve, reject) => {
          blobStream.on('error', (err) => {
            console.error(`Error uploading ${file.originalname} to GCS:`, err);
            reject(new Error(`Failed to upload image ${file.originalname}: ${err.message}`));
          });
          blobStream.on('finish', () => {
            const publicUrl = `https://storage.googleapis.com/${GCS_BUCKET_NAME}/${blob.name}`;
            imageUrls.push(publicUrl);
            console.log(`Successfully uploaded ${file.originalname} to ${publicUrl}`);
            resolve();
          });
          blobStream.end(file.buffer);
        });
      }
    } else {
      console.log('No image files found in req.files.images to upload.');
    }

    // Calculate total tax and service charge from the combined items array
    let totalTax = 0;
    let totalServiceCharge = 0;
    const itemsToSave = [];

    parsedItems.forEach(item => {
      if (item.type === 'tax') {
        totalTax += item.price;
      } else if (item.type === 'service_charge') {
        totalServiceCharge += item.price;
      } else {
        itemsToSave.push(item); // Only push actual items
      }
    });

    const receiptData = {
      owner: ownerUid,
      receiptTitle: receiptTitle,
      items: itemsToSave, // Use the filtered items array
      participants: parsedParticipants.map(p => p.uid), // Store only UIDs of participants
      tax: totalTax,
      serviceCharge: totalServiceCharge,
      createdDate: admin.firestore.FieldValue.serverTimestamp(),
      imageUrls: imageUrls,
    };

    const docRef = await db.collection('receipts').add(receiptData);

    res.status(201).json({ message: 'Receipt saved successfully', receiptId: docRef.id });

  } catch (error) {
    console.error('Error saving receipt:', error);
    res.status(500).json({ message: 'Failed to save receipt.', error: error.message });
  }
});

app.listen(port, () => {
  console.log(`Backend server listening at http://localhost:${port}`);
});
