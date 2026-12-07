// backend/src/config/categoryStore.js
const fs = require('fs');
const path = require('path');
const { categories: defaultCategories } = require('./staticData');

const filePath = path.join(__dirname, 'categories.json');

const getCategories = (orgId = 'orgA') => {
  try {
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (data[orgId] && Array.isArray(data[orgId])) {
        return data[orgId];
      }
      if (data.default && Array.isArray(data.default)) {
        return data.default;
      }
    }
  } catch (err) {
    console.error("Error reading categories.json:", err);
  }
  return [...defaultCategories];
};

const saveCategories = (categoriesList, orgId = 'orgA') => {
  try {
    let data = {};
    if (fs.existsSync(filePath)) {
      try {
        data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (e) {
        data = {};
      }
    }
    data[orgId] = categoriesList;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return categoriesList;
  } catch (err) {
    console.error("Error saving categories.json:", err);
    return categoriesList;
  }
};

module.exports = { getCategories, saveCategories };