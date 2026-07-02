import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../services/api';

const initialState = {
  conversations: [],
  activeConversationId: null,
  messages: [],
  citations: [],
  streamingMessageText: '',
  loadingHistory: false,
  sendingQuery: false,
  error: null
};

// Fetch list of all conversations
export const fetchConversations = createAsyncThunk(
  'chat/fetchConversations',
  async (_, thunkAPI) => {
    try {
      const response = await api.get('/api/chat/history');
      return response.data.data;
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to fetch conversations';
      return thunkAPI.rejectWithValue(message);
    }
  }
);

// Fetch messages for a specific conversation
export const fetchMessages = createAsyncThunk(
  'chat/fetchMessages',
  async (conversationId, thunkAPI) => {
    try {
      const response = await api.get(`/api/chat/history?conversationId=${conversationId}`);
      return response.data.data; // contains conversation info and messages list
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to fetch messages';
      return thunkAPI.rejectWithValue(message);
    }
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setActiveConversationId: (state, action) => {
      state.activeConversationId = action.payload;
      state.messages = [];
      state.citations = [];
      state.streamingMessageText = '';
    },
    startStream: (state, action) => {
      state.sendingQuery = true;
      state.streamingMessageText = '';
      state.citations = [];
      // Push user query immediately to the message list
      state.messages.push({
        _id: 'temp-user-msg',
        sender: 'user',
        text: action.payload.question,
        createdAt: new Date().toISOString()
      });
    },
    appendStreamToken: (state, action) => {
      state.streamingMessageText += action.payload;
    },
    setStreamMetadata: (state, action) => {
      const { conversationId, citations } = action.payload;
      state.activeConversationId = conversationId;
      state.citations = citations;
    },
    finishStream: (state, action) => {
      state.sendingQuery = false;
      const { text } = action.payload;
      // Push the complete assistant message to list
      state.messages.push({
        _id: `temp-assistant-${Date.now()}`,
        sender: 'assistant',
        text: text,
        citations: state.citations,
        createdAt: new Date().toISOString()
      });
      state.streamingMessageText = '';
      state.citations = [];
    },
    cancelStream: (state) => {
      state.sendingQuery = false;
      state.streamingMessageText = '';
      state.citations = [];
    },
    clearChatError: (state) => {
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      // Fetch conversations
      .addCase(fetchConversations.pending, (state) => {
        state.loadingHistory = true;
      })
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.loadingHistory = false;
        state.conversations = action.payload;
      })
      .addCase(fetchConversations.rejected, (state, action) => {
        state.loadingHistory = false;
        state.error = action.payload;
      })
      // Fetch messages
      .addCase(fetchMessages.pending, (state) => {
        state.loadingHistory = true;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        state.loadingHistory = false;
        state.activeConversationId = action.payload.conversation._id;
        state.messages = action.payload.messages;
      })
      .addCase(fetchMessages.rejected, (state, action) => {
        state.loadingHistory = false;
        state.error = action.payload;
      });
  }
});

export const {
  setActiveConversationId,
  startStream,
  appendStreamToken,
  setStreamMetadata,
  finishStream,
  cancelStream,
  clearChatError
} = chatSlice.actions;

export default chatSlice.reducer;
