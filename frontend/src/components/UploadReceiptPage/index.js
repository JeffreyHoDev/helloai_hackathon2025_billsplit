import React, { useState, useEffect, useCallback } from 'react';
import { getAuth } from 'firebase/auth';
import { useNavigate } from 'react-router-dom'; // Import useNavigate
import styles from './UploadReceiptPage.module.scss';

const UploadReceiptPage = () => {
  const auth = getAuth();
  const navigate = useNavigate(); // Initialize useNavigate
  const [selectedImages, setSelectedImages] = useState([]);
  const [receiptTitle, setReceiptTitle] = useState('');
  const [aiItems, setAiItems] = useState([]); // Items identified by AI
  const [manualItems, setManualItems] = useState([]); // Manually added items
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [friends, setFriends] = useState([]); // List of user's friends
  const [selectedParticipants, setSelectedParticipants] = useState([]); // Participants for this receipt
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch friends list on component mount
  useEffect(() => {
    const fetchFriends = async () => {
      setLoading(true);
      setError(null);
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('User not authenticated.');
        const idToken = await user.getIdToken();

        const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/friends`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) throw new Error('Failed to fetch friends.');
        const friendsData = await response.json();
        setFriends(friendsData);

        // Add logged-in user as default participant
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
  }, [auth]);

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    setSelectedImages(files); // Store File objects directly
  };

  const handleAnalyzeWithAI = async () => {
    if (selectedImages.length === 0) {
      setError('Please select images to analyze.');
      return;
    }

    setAiLoading(true);
    setError(null);
    setAiItems([]); // Clear previous AI results

    const formData = new FormData();
    selectedImages.forEach((image) => {
      formData.append(`receipts`, image);
    });

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/process-receipts`, {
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
        // Set receipt title from the first receipt if available
        if (result.receipts.length > 0 && result.receipts[0].title) {
          setReceiptTitle(result.receipts[0].title);
        }

        result.receipts.forEach(receipt => {
          if (receipt.items && Array.isArray(receipt.items)) {
            const mappedItems = receipt.items.map(item => ({
              name: item.name, // Use name directly from AI response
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

      // Add aggregated tax and service charge as items to aiItems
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

  const handleUpdateAiItem = (index, field, value) => {
    setAiItems(prevItems =>
      prevItems.map((item, i) =>
        i === index ? { ...item, [field]: field === 'price' ? parseFloat(value) || 0 : value } : item
      )
    );
  };

  const handleRemoveAiItem = (index) => {
    setAiItems(aiItems.filter((_, i) => i !== index));
  };

  const handleAddManualItem = () => {
    if (newItemName.trim() && newItemPrice.trim()) {
      setManualItems([...manualItems, { name: newItemName, price: parseFloat(newItemPrice), type: 'item' }]);
      setNewItemName('');
      setNewItemPrice('');
    }
  };

  const handleUpdateManualItem = (index, field, value) => {
    setManualItems(prevItems =>
      prevItems.map((item, i) =>
        i === index ? { ...item, [field]: field === 'price' ? parseFloat(value) || 0 : value } : item
      )
    );
  };

  const handleRemoveManualItem = (index) => {
    setManualItems(manualItems.filter((_, i) => i !== index));
  };

  const handleParticipantChange = (e) => {
    const friendUid = e.target.value;
    const isChecked = e.target.checked;
    const friend = friends.find(f => f.uid === friendUid);

    if (!friend) return; // Should not happen

    if (isChecked) {
      // Add friend if not already selected
      if (!selectedParticipants.some(p => p.uid === friend.uid)) {
        setSelectedParticipants([...selectedParticipants, friend]);
      }
    } else {
      // Remove friend, but not the current user
      if (friend.uid !== auth.currentUser.uid) {
        setSelectedParticipants(selectedParticipants.filter(p => p.uid !== friend.uid));
      }
    }
  };

  const handleRemoveParticipant = (uidToRemove) => {
    setSelectedParticipants(selectedParticipants.filter(p => p.uid !== uidToRemove));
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

    selectedImages.forEach((image) => {
      formData.append('images', image); // Use 'images' as the field name for backend multer
    });

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated.');
      const idToken = await user.getIdToken();

      const response = await fetch(`${process.env.REACT_APP_BACKEND_HOST}/api/receipts`, {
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
      // Navigate to dashboard after successful save
      navigate('/dashboard');

    } catch (err) {
      console.error('Error saving receipt:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const calculateTotal = (items) => {
    return items.reduce((sum, item) => sum + item.price, 0);
  };

  const totalIdentified = calculateTotal(aiItems.filter(item => item.type === 'item'));
  const totalTax = calculateTotal(aiItems.filter(item => item.type === 'tax'));
  const totalServiceCharge = calculateTotal(aiItems.filter(item => item.type === 'service_charge'));
  const totalManual = calculateTotal(manualItems);
  const grandTotal = totalIdentified + totalTax + totalServiceCharge + totalManual;

  return (
    <div className={styles.uploadPageContainer}>
      <h2 className={styles.pageTitle}>Upload New Receipt</h2>

      {error && <p className={styles.errorMessage}>{error}</p>}
      {loading && <p>Loading friends...</p>}

      <div className={styles.mainContentWrapper}>
        <div className={styles.leftColumn}>
          <div className={styles.sectionCard}>
            <h3 className={styles.sectionTitle}>Upload Images</h3>
            <div className={styles.formGroup}>
              <div className={styles.fileInputContainer}>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleImageChange}
                  className={styles.fileInput}
                  id="imageUpload"
                />
                <label htmlFor="imageUpload">Click to select images or drag and drop</label>
              </div>
              <div className={styles.imagePreviews}>
                {selectedImages.map((file, index) => (
                  <img key={index} src={URL.createObjectURL(file)} alt={`Receipt Preview ${index + 1}`} className={styles.imagePreview} />
                ))}
              </div>
            </div>
            <button onClick={handleAnalyzeWithAI} className={styles.analyzeButton} disabled={selectedImages.length === 0 || aiLoading}>
              {aiLoading ? 'Analyzing...' : 'Analyze with AI'}
            </button>
          </div>

          <div className={styles.sectionCard}>
            <h3 className={styles.sectionTitle}>Participants</h3>
            <div className={styles.formGroup}>
              <label className={styles.label}>Select Participants:</label>
              <div className={styles.friendsList}>
                {friends.map(friend => (
                  <div key={friend.uid} className={styles.friendCheckboxItem}>
                    <input
                      type="checkbox"
                      id={`friend-${friend.uid}`}
                      value={friend.uid}
                      checked={selectedParticipants.some(p => p.uid === friend.uid)}
                      onChange={handleParticipantChange}
                      disabled={friend.uid === auth.currentUser.uid} // Disable checkbox for current user
                    />
                    <label htmlFor={`friend-${friend.uid}`}>{friend.displayName || friend.email}</label>
                  </div>
                ))}
              </div>
            </div>
            <div className={styles.participantList}>
              {selectedParticipants.map(participant => (
                <span key={participant.uid} className={styles.participantTag}>
                  {participant.displayName || participant.email}
                  {participant.uid !== auth.currentUser.uid && (
                    <button onClick={() => handleRemoveParticipant(participant.uid)} className={styles.removeParticipant}>&times;</button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.rightColumn}>
          <div className={styles.sectionCard}>
            <h3 className={styles.sectionTitle}>Receipt Details</h3>
            <div className={styles.formGroup}>
              <label htmlFor="receiptTitle" className={styles.label}>Receipt Title:</label>
              <input
                type="text"
                id="receiptTitle"
                className={styles.textInput}
                value={receiptTitle}
                onChange={(e) => setReceiptTitle(e.target.value)}
                placeholder="e.g., Dinner at Italian Place"
              />
            </div>
          </div>

          <div className={styles.sectionCard}>
            <h3 className={styles.sectionTitle}>Items</h3>
            {aiItems.filter(item => item.type === 'item').length === 0 && manualItems.length === 0 ? (
              <p>No items identified yet. Upload an image and click "Analyze with AI" or add manually.</p>
            ) : (
              <>
                {aiItems.map((item, index) =>
                  item.type === 'item' &&
                  <div key={`ai-item-${index}`} className={styles.aiItemEditable}>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => handleUpdateAiItem(index, 'name', e.target.value)}
                      className={styles.aiItemInputName}
                    />
                    <input
                      type="number"
                      value={item.price.toFixed(2)}
                      onChange={(e) => handleUpdateAiItem(index, 'price', e.target.value)}
                      className={styles.aiItemInputPrice}
                    />
                    <button onClick={() => handleRemoveAiItem(index)} className={styles.removeParticipant}>&times;</button>
                  </div>
                )}
                {manualItems.length > 0 && (
                  <>
                    {manualItems.map((item, index) => (
                      <div key={`manual-item-${index}`} className={styles.aiItemEditable}>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateManualItem(index, 'name', e.target.value)}
                          className={styles.aiItemInputName}
                        />
                        <input
                          type="number"
                          value={item.price.toFixed(2)}
                          onChange={(e) => handleUpdateManualItem(index, 'price', e.target.value)}
                          className={styles.aiItemInputPrice}
                        />
                        <button onClick={() => handleRemoveManualItem(index)} className={styles.removeParticipant}>&times;</button>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}

            <div className={styles.manualItemInput}>
              <input
                type="text"
                placeholder="Item Name"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className={styles.textInput}
              />
              <input
                type="number"
                placeholder="Price"
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                className={styles.textInput}
              />
              <button onClick={handleAddManualItem} className={styles.manualItemButton}>Add</button>
            </div>
          </div>

          <div className={styles.sectionCard}>
            <h3 className={styles.sectionTitle}>Summary</h3>
            {aiItems.filter(item => item.type === 'tax').length > 0 && (
              <div className={styles.aiItem}>
                <span className={styles.aiItemName}>Tax</span>
                <span>${totalTax.toFixed(2)}</span>
              </div>
            )}
            {aiItems.filter(item => item.type === 'service_charge').length > 0 && (
              <div className={styles.aiItem}>
                <span className={styles.aiItemName}>Service Charge</span>
                <span>${totalServiceCharge.toFixed(2)}</span>
              </div>
            )}
            <div className={styles.aiItem}>
              <span className={styles.aiItemName}>Total Identified</span>
              <span>${totalIdentified.toFixed(2)}</span>
            </div>
            {manualItems.length > 0 && (
              <div className={styles.aiItem}>
                <span className={styles.aiItemName}>Total Manual</span>
                <span>${totalManual.toFixed(2)}</span>
              </div>
            )}
            <div className={styles.grandTotal}>
              <span className={styles.aiItemName}>Grand Total</span>
              <span>${grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <button onClick={handleSaveReceipt} className={styles.saveButton}>Save Receipt</button>
        </div>
      </div>
    </div>
  );
};

export default UploadReceiptPage;
