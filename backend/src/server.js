import { createApp } from './app.js';
const port = Number(process.env.PORT || 4000);
createApp().listen(port, () => console.log(`RCMS API siap di http://localhost:${port}/api/v1`));
