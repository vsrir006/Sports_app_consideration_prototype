
# Sports App — how to get this running on your machine
 
This is the pickup sports game app I've been building. The app lets you coordinate games and also lets you meet new people through games. It's a React Native/Expo frontend talking to a Flask backend backed by Postgres, plus Google Places for finding nearby venues. Still very much a work in progress, so a few things are a bit janky.

## What you'll need first
 
- Node.js  - https://nodejs.org/en/download 
- Python 3.10+ - this is just your Python version
- Postgres running locally - https://www.postgresql.org/download/ if you don't already have it, this holds all our tables to create the tables, you'll find the up to date schemes in the SQL implementation branch as it is subject to constant changes the most recent changes should be posted to SQL_implementation. once postgres is installed create a new database called sports_app and run that query in schema.sql under backend/database. remember your password you will need to insert that in your db.py to make sure your PostgreSQL storage runs properly. 
- A Google Places API key (ask me for one, or make your own in Google Cloud) - store this in a .env with something like API_KEY= "insertAPIkey" 
- requirements:
On your phone install the Expo Go app. 
When you eventually run npm expo start, you will have to scan the QR code on your phone. That will start the app's frontend in the Expo Go app. This makes testing much easier compared to doing it in a browser.


  Before running the backend, you will need to install a few requirements: 

   Flask
  
   flask-cors
  
   python-dotenv
  
   requests
  
   SQLAlchemy
  
   psycopg2-binary
  
   google-auth
  
   google-api-python-client
  
   These are all the requirements I can remember; if there are any missing, the error message should tell you what you're missing. I had to install them individually, so I didn't make a requirements.txt. It might be easier to just put them in a file called requirements.txt and install that instead of doing them individually.
# Running the app
To run the front end, from root run
```bash
npm install
npx expo start
```
to get the backend working: 
Note this is Windows-specific. 
```bash
cd backend
python -m venv venv
source venv/Scripts/activate
pip install all the requirements I mentioned individually or:  pip install -r whatever.txtfiletheyarein.
python server.py
```
Before this can work, since this is still mid-development, several frontend files have a hard-coded backend path seen as 
```bash
const BACKEND_URL = 'http://serverIPgit :5000'; 
```
You will find these files under /app/(tabs). To get your server IP, just open Command Prompt and type ipconfig, then copy your IPv4 address 
You should be all good to run now. Let me know if there are any issues with your setup. 
