const fs = require('fs');
const path = require('path');

async function testPipeline() {
  console.log('Sending test_tamil_pure.mp3 to http://localhost:3000/api/process-audio ...');
  
  const filePath = path.join(__dirname, 'test_tamil_pure.mp3');
  const fileBuffer = fs.readFileSync(filePath);
  const blob = new Blob([fileBuffer], { type: 'audio/mp3' });

  const formData = new FormData();
  formData.append('audio', blob, 'test_tamil_pure.mp3');

  const startTime = Date.now();
  const res = await fetch('http://localhost:3000/api/process-audio', {
    method: 'POST',
    body: formData
  });

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`Response status: ${res.status} (took ${duration}s)`);

  const data = await res.json();
  console.log('\n--- EXTRACTED MINUTES OF MEETING ---');
  console.log(JSON.stringify(data, null, 2));

  if (data.success && data.data) {
    console.log('\n✅ PIPELINE TEST PASSED!');
    console.log(`Title: ${data.data.title}`);
    console.log(`Overview: ${data.data.overview}`);
    console.log(`Decisions count: ${data.data.decisions?.length}`);
    console.log(`Action items count: ${data.data.action_items?.length}`);
  } else {
    console.error('❌ Pipeline failed:', data);
  }
}

testPipeline().catch(console.error);
