# LinguistQuery AI - Documentation

## Project Overview
LinguistQuery AI is a sophisticated multilingual intelligent query system that integrates voice input, document analysis (PDF), structured data querying (SQL), and general web search. It uses Small Language Models (SLMs) via the Gemini API to orchestrate complex pipelines.

## 1. User Interface (Frontend)
- **Framework**: React 19 with Tailwind CSS.
- **Styling**: Modern, minimal "Editorial" aesthetic (Recipe 1 & 4 inspired).
- **Icons**: Lucide-React.
- **Animations**: Motion (framer-motion).
- **Features**:
  - **Language Selection**: Supports English, Hindi, Tamil, Telugu, and more.
  - **Speech-to-Text**: Uses the browser's Web Speech API for real-time transcription in the selected language.
  - **Text-to-Speech**: Uses Gemini's TTS model (`gemini-2.5-flash-preview-tts`) for high-quality audio responses.
  - **PDF Upload**: Drag-and-drop or click-to-upload PDF files for contextual analysis.

## 2. Query Processing Architecture

### Step 1: Input Handling
The system accepts text or voice. Voice is converted to text using `SpeechRecognition`.

### Step 2: Translation Layer
If the input is not in English, it is translated to English using `gemini-3-flash-preview`. This ensures a consistent internal processing language.

### Step 3: Pipeline Selection (SLM Router)
A classification prompt is sent to Gemini to determine the user's intent:
- **Document Query**: If the user asks about the uploaded PDF.
- **Database Query**: If the user asks for structured data (e.g., "What is the price of a laptop?").
- **Internet Query**: For general knowledge or current events.

## 3. Pipelines

### 📄 Document Pipeline
- **Backend**: `pdf-parse` extracts text from uploaded PDFs.
- **Logic**: The extracted text is sent as context to Gemini along with the user's query.
- **SLM Role**: Context understanding and summarization.

### 🗄️ Database Pipeline
- **Backend**: `better-sqlite3` manages a local SQLite database (`app.db`).
- **Logic**: 
  1. Gemini converts the Natural Language query into a valid SQL `SELECT` statement.
  2. The server executes the SQL.
  3. Gemini interprets the raw JSON results into a friendly human-readable response.
- **SLM Role**: NL-to-SQL conversion and result interpretation.

### 🌐 Internet Pipeline
- **Logic**: Uses Gemini's `googleSearch` tool grounding to fetch real-time information from the web.
- **SLM Role**: Query refinement and information extraction.

## 4. Response Handling
- The final response is generated in English.
- If the user's original language was not English, the response is translated back.
- The user can click the "Volume" icon to hear the response via Gemini TTS.

## 5. Backend Implementation
- **Server**: Express.js.
- **Vite Integration**: Serves the React frontend as middleware.
- **Endpoints**:
  - `POST /api/upload-pdf`: Handles file uploads and text extraction.
  - `POST /api/query-db`: Executes SQL queries against the SQLite database.

## 7. How to Use
1.  **Select Language**: Use the dropdown in the header to choose your preferred language (e.g., Hindi, Tamil).
2.  **Input Query**:
    -   **Text**: Type your question in the chat box.
    -   **Voice**: Click the microphone icon and speak. The system will transcribe your speech.
3.  **Upload PDF (Optional)**: Click "Upload PDF" to provide a document for analysis.
4.  **Receive Response**: The AI will process your query through the appropriate pipeline and respond in your selected language.
5.  **Listen**: Click the volume icon on any AI response to hear it spoken aloud.

## 8. Test Examples

### Database Queries (Structured Data)
-   "What is the price of a Laptop?"
-   "Show me all products in the Electronics category."
-   "List products with stock less than 10."
-   "How many appliances do we have?"

### Document Queries (Requires PDF Upload)
-   "Summarize this document for me."
-   "What are the main findings mentioned in section 2?"
-   "Who is the author of this PDF?"
-   "Extract all dates mentioned in the text."

### Internet Queries (General Knowledge)
-   "What is the current weather in New York?"
-   "Who is the CEO of Google?"
-   "Explain the theory of relativity in simple terms."
-   "What are the top news headlines today?"

### Multilingual Tests
-   **Hindi**: "लैपटॉप की कीमत क्या है?" (Database)
-   **Tamil**: "இன்றைய முக்கிய செய்திகள் என்ன?" (Internet)
-   **Telugu**: "ఈ పత్రం దేని గురించి?" (Document - if PDF uploaded)
-   **Spanish**: "¿Cuál es el precio del teléfono inteligente?" (Database)
