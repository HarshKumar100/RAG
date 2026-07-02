import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../services/api';

const initialState = {
  documents: [],
  stats: {
    totalDocuments: 0,
    totalChats: 0,
    storageUsedBytes: 0,
    storageUsedFormatted: '0.00 MB'
  },
  loading: false,
  uploading: false,
  uploadProgress: 0,
  error: null
};

// Fetch all user documents with optional search parameters
export const fetchDocuments = createAsyncThunk(
  'documents/fetch',
  async (params = {}, thunkAPI) => {
    try {
      const response = await api.get('/api/documents', { params });
      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to fetch documents';
      return thunkAPI.rejectWithValue(message);
    }
  }
);

// Upload document with progress tracking
export const uploadDocument = createAsyncThunk(
  'documents/upload',
  async ({ file, tags }, thunkAPI) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (tags && tags.length > 0) {
        formData.append('tags', JSON.stringify(tags));
      }

      const response = await api.post('/api/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          thunkAPI.dispatch(setUploadProgress(progress));
        }
      });

      // Refetch documents to update list and stats
      thunkAPI.dispatch(fetchDocuments());
      return response.data.data;
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to upload document';
      return thunkAPI.rejectWithValue(message);
    }
  }
);

// Delete document
export const deleteDocument = createAsyncThunk(
  'documents/delete',
  async (id, thunkAPI) => {
    try {
      await api.delete(`/api/documents/${id}`);
      thunkAPI.dispatch(fetchDocuments());
      return id;
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to delete document';
      return thunkAPI.rejectWithValue(message);
    }
  }
);

const documentSlice = createSlice({
  name: 'documents',
  initialState,
  reducers: {
    setUploadProgress: (state, action) => {
      state.uploadProgress = action.payload;
    },
    resetUploadProgress: (state) => {
      state.uploadProgress = 0;
      state.uploading = false;
    },
    clearDocError: (state) => {
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      // Fetch documents
      .addCase(fetchDocuments.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDocuments.fulfilled, (state, action) => {
        state.loading = false;
        state.documents = action.payload?.data || [];
        state.stats = action.payload?.stats || initialState.stats;
      })
      .addCase(fetchDocuments.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Upload document
      .addCase(uploadDocument.pending, (state) => {
        state.uploading = true;
        state.uploadProgress = 0;
        state.error = null;
      })
      .addCase(uploadDocument.fulfilled, (state) => {
        state.uploading = false;
        state.uploadProgress = 100;
      })
      .addCase(uploadDocument.rejected, (state, action) => {
        state.uploading = false;
        state.uploadProgress = 0;
        state.error = action.payload;
      });
  }
});

export const { setUploadProgress, resetUploadProgress, clearDocError } = documentSlice.actions;
export default documentSlice.reducer;
