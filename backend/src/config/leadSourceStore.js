// backend/src/config/leadSourceStore.js
const fs = require('fs');
const path = require('path');

const defaultLeadSources = [
  'Website',
  'LinkedIn',
  'Facebook',
  'Instagram',
  'Google Ads',
  'Referral',
  'Cold Call',
  'Email Campaign',
  'WhatsApp',
  'Other'
];

const filePath = path.join(__dirname, 'leadSources.json');

const getLeadSources = (orgId = 'orgA') => {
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
    console.error("Error reading leadSources.json:", err);
  }
  return [...defaultLeadSources];
};

const saveLeadSources = (sourcesList, orgId = 'orgA') => {
  try {
    let data = {};
    if (fs.existsSync(filePath)) {
      try {
        data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (e) {
        data = {};
      }
    }
    data[orgId] = sourcesList;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return sourcesList;
  } catch (err) {
    console.error("Error saving leadSources.json:", err);
    return sourcesList;
  }
};

module.exports = { getLeadSources, saveLeadSources, defaultLeadSources };
