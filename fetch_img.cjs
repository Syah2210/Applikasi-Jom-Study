const https = require('https');
https.get('https://postimg.cc/w7Xv374V', (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    const match = data.match(/https:\/\/i\.postimg\.cc\/[^"']+/);
    console.log(match ? match[0] : 'Not found');
  });
});
