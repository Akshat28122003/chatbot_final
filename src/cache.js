// Cache utility for storing and retrieving chat history

const CHAT_CACHE_KEY = 'nl_query_agent_chats';

/**
 * Get all saved chats from cache
 * @returns {Array} Array of chat objects
 */
export const getChats = () => {
  try {
    const chats = localStorage.getItem(CHAT_CACHE_KEY);
    return chats ? JSON.parse(chats) : [];
  } catch (error) {
    console.error('Error retrieving chats from cache:', error);
    return [];
  }
};

/**
 * Save a chat to cache
 * @param {Object} chatData - Chat data to save
 * @returns {string} Chat ID
 */
export const saveChat = (chatData) => {
  try {
    const chats = getChats();
    const chatId = chatData.id || `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const chat = {
      id: chatId,
      title: chatData.title || 'New Chat',
      query: chatData.query || '',
      refined: chatData.refined || null,
      editedRefinedQuery: chatData.editedRefinedQuery || '',
      editedBacktestQuery: chatData.editedBacktestQuery || '',
      reasoning: chatData.reasoning || null,
      result: chatData.result || null,
      timestamp: chatData.timestamp || Date.now(),
      updatedAt: Date.now()
    };

    // Check if chat already exists (update) or add new
    const existingIndex = chats.findIndex(c => c.id === chatId);
    if (existingIndex >= 0) {
      chats[existingIndex] = chat;
    } else {
      chats.unshift(chat); // Add to beginning
    }

    // Keep only last 50 chats
    const limitedChats = chats.slice(0, 50);
    localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(limitedChats));
    
    return chatId;
  } catch (error) {
    console.error('Error saving chat to cache:', error);
    return null;
  }
};

/**
 * Get a specific chat by ID
 * @param {string} chatId - Chat ID
 * @returns {Object|null} Chat object or null
 */
export const getChatById = (chatId) => {
  try {
    const chats = getChats();
    return chats.find(chat => chat.id === chatId) || null;
  } catch (error) {
    console.error('Error retrieving chat by ID:', error);
    return null;
  }
};

/**
 * Delete a chat from cache
 * @param {string} chatId - Chat ID to delete
 */
export const deleteChat = (chatId) => {
  try {
    const chats = getChats();
    const filteredChats = chats.filter(chat => chat.id !== chatId);
    localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(filteredChats));
  } catch (error) {
    console.error('Error deleting chat from cache:', error);
  }
};

/**
 * Clear all chats from cache
 */
export const clearAllChats = () => {
  try {
    localStorage.removeItem(CHAT_CACHE_KEY);
  } catch (error) {
    console.error('Error clearing chats from cache:', error);
  }
};

/**
 * Generate a chat title from query
 * @param {string} query - User query
 * @returns {string} Generated title
 */
export const generateChatTitle = (query) => {
  if (!query || !query.trim()) return 'New Chat';
  
  // Take first 50 characters and clean up
  const title = query.trim().substring(0, 50);
  return title.length < query.trim().length ? title + '...' : title;
};

