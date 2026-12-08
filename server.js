let express = require('express');
let app = express();
let port = 3000;
app.use(express.static('public'));
app.listen(port, () => {
 console.log(`Server running at http://localhost:${port}`);
});
