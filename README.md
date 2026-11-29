# EchoBridge

## Backend (terminal 1)
    cd backend
    python -m venv venv && venv\Scripts\activate      (Mac/Linux: source venv/bin/activate)
    pip install -r requirements.txt
    set OPENAI_API_KEY=sk-...                         (Mac/Linux: export OPENAI_API_KEY=sk-...)
    python app.py

## Frontend (terminal 2)
    cd frontend
    npm install
    npm run dev

Open http://localhost:5173 in Chrome or Edge (needed for voice input).
