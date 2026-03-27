# NagarikSetu Civic Portal

This project runs as a React-based civic portal with separate citizen and politician workspaces plus a Python chatbot backend.

## Current features

- Citizen login, registration, complaint filing, petition support, poll voting, meeting requests, project tracking, notifications, and CSV export
- Politician issue review, petition decisions, poll creation, meeting management, project tracking, announcements, and promise management
- Floating chatbot launcher backed by Python through `/api/chat`

## Run locally

1. Start the Python server:

   ```bash
   python server.py
   ```

   If `python` is not mapped on your machine, use:

   ```bash
   py -3 server.py
   ```

2. Open:

   ```text
   http://127.0.0.1:8000
   ```

## Endpoints

- `GET /api/health`
- `POST /api/chat`

Example payload:

```json
{
  "message": "Track ticket NS-2401"
}
```

## Notes

- Portal data and chat history are stored in browser local storage.
- Chatbot ticket creation is in-memory for the current Python session.
- React is loaded from CDN modules in the browser, so internet access is needed for the React runtime and fonts.
