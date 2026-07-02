const fs = require('fs');
const path = require('path');

const DB_DIR = path.join(__dirname, '../local_db');

const getFilePath = (table) => path.join(DB_DIR, `${table}.json`);

// Read from JSON file
const readTable = (table) => {
  const filePath = getFilePath(table);
  if (!fs.existsSync(filePath)) {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify([], null, 2), 'utf-8');
    return [];
  }
  try {
    const data = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
};

// Write to JSON file
const writeTable = (table, data) => {
  const filePath = getFilePath(table);
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
};

const jsonDb = {
  // Simulates Model.find()
  find: async (table, filter = {}) => {
    const data = readTable(table);
    return data.filter(item => {
      for (let key in filter) {
        const val = filter[key];
        if (val && typeof val === 'object') {
          // Regular Expression filter (Mongoose style)
          if (val.$regex) {
            const regex = new RegExp(val.$regex, val.$options || '');
            if (!regex.test(item[key])) return false;
          } 
          // Array element check (Mongoose style)
          else if (val.$in) {
            if (Array.isArray(item[key])) {
              const hasIntersect = val.$in.some(v => item[key].includes(v));
              if (!hasIntersect) return false;
            } else {
              const itemValStr = item[key]?.toString();
              const inListStr = val.$in.map(v => v?.toString());
              if (!inListStr.includes(itemValStr)) return false;
            }
          } 
          // Date ranges (Mongoose style)
          else if (val.$gte || val.$lte) {
            const dateVal = new Date(item[key]);
            if (val.$gte && dateVal < new Date(val.$gte)) return false;
            if (val.$lte && dateVal > new Date(val.$lte)) return false;
          }
        } else {
          // Direct field match
          // If we compare ObjectIds, convert both to string
          const itemVal = item[key]?.toString();
          const filterVal = val?.toString();
          if (itemVal !== filterVal) return false;
        }
      }
      return true;
    });
  },

  // Simulates Model.findOne()
  findOne: async (table, filter = {}) => {
    const items = await jsonDb.find(table, filter);
    return items[0] || null;
  },

  // Simulates Model.findById()
  findById: async (table, id) => {
    if (!id) return null;
    const data = readTable(table);
    return data.find(item => item._id === id.toString()) || null;
  },

  // Simulates Model.create()
  create: async (table, doc) => {
    const data = readTable(table);
    const newDoc = {
      _id: Math.random().toString(36).substring(2, 11) + Date.now().toString(36),
      createdAt: new Date().toISOString(),
      ...doc
    };
    data.push(newDoc);
    writeTable(table, data);
    return newDoc;
  },

  // Simulates Model.insertMany()
  insertMany: async (table, docs) => {
    const data = readTable(table);
    const createdDocs = docs.map(doc => ({
      _id: Math.random().toString(36).substring(2, 11) + Date.now().toString(36),
      createdAt: new Date().toISOString(),
      ...doc
    }));
    data.push(...createdDocs);
    writeTable(table, data);
    return createdDocs;
  },

  // Simulates Model.findByIdAndDelete()
  findByIdAndDelete: async (table, id) => {
    if (!id) return null;
    let data = readTable(table);
    const docToDelete = data.find(item => item._id === id.toString());
    data = data.filter(item => item._id !== id.toString());
    writeTable(table, data);
    return docToDelete || null;
  },

  // Simulates Model.deleteMany()
  deleteMany: async (table, filter = {}) => {
    let data = readTable(table);
    const initialLength = data.length;
    
    const filtered = data.filter(item => {
      let matches = true;
      for (let key in filter) {
        const itemVal = item[key]?.toString();
        const filterVal = filter[key]?.toString();
        if (itemVal !== filterVal) {
          matches = false;
          break;
        }
      }
      return !matches; // Retain elements that do not match the deletion filter
    });
    
    writeTable(table, filtered);
    return { deletedCount: initialLength - filtered.length };
  },

  // Simulates Model.updateMany()
  updateMany: async (table, filter = {}, update = {}, options = {}) => {
    let data = readTable(table);
    let matchedCount = 0;
    
    data = data.map(item => {
      let matches = true;
      for (let key in filter) {
        const itemVal = item[key]?.toString();
        const filterVal = filter[key]?.toString();
        if (itemVal !== filterVal) {
          matches = false;
          break;
        }
      }
      
      if (matches) {
        matchedCount++;
        if (update.$set) {
          for (let uKey in update.$set) {
            // Specific array filter support for cleaning message citations upon document deletion
            if (uKey === 'citations.$[elem].docName' && options.arrayFilters) {
              const filterDocId = options.arrayFilters[0]['elem.docId']?.toString();
              item.citations = item.citations?.map(cite => {
                if (cite.docId?.toString() === filterDocId) {
                  return { ...cite, docName: update.$set[uKey] };
                }
                return cite;
              }) || [];
            } else {
              item[uKey] = update.$set[uKey];
            }
          }
        }
      }
      return item;
    });

    writeTable(table, data);
    return { matchedCount };
  },

  // Helper to count documents
  countDocuments: async (table, filter = {}) => {
    const items = await jsonDb.find(table, filter);
    return items.length;
  }
};

module.exports = jsonDb;
