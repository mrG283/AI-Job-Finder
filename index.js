const express = require('express');
const path = require('path');
const multer = require('multer');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const indexRouter = require('./routes/index');
require('dotenv').config();

const app = express();
const port = 3000;

const upload = multer({ storage: multer.memoryStorage() });

const GEMINI_API_KEY = process.env.GOOGLE_API_KEY;

app.use(express.static(path.join(__dirname, 'public')));
app.use('/', indexRouter);

app.post('/analyze', upload.single('resumeFile'), async (req, res) => {
    try {
        let resumeText = req.body.resumeText || '';
        let jobPreferences = req.body.jobPreferences;

        if (req.file) {
            const buffer = req.file.buffer;
            if (req.file.mimetype === 'application/pdf') {
                resumeText = (await pdf(buffer)).text;
            } else if (req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
                resumeText = (await mammoth.extractRawText({ buffer })).value;
            }
        }

        if (!resumeText || !jobPreferences) {
            return res.status(400).json({ error: 'Resume and job preferences are required.' });
        }

        console.log(`Searching mock database for jobs with preferences: ${jobPreferences}`);
        const jobListings = findMockJobs(jobPreferences);
        
        if (!jobListings || jobListings.length === 0) {
            return res.status(404).json({ error: "Could not find any jobs in our database for the selected preferences." });
        }

        console.log(`Analyzing resume against ${jobListings.length} jobs...`);
        const prompt = createPrompt(resumeText, jobListings);
        const analysis = await callGeminiAPI(prompt);
        
        res.json({ report: analysis });

    } catch (error) {
        console.error('Server Error:', error);
        res.status(500).json({ error: 'Failed to process your request.' });
    }
});

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});



const mockJobDatabase = [
    {
        category: "Software Engineer",
        title: "Senior Python Developer",
        company_name: "Innovate Inc.",
        description: "Seeking a Senior Python Developer with 5+ years of experience in Django and cloud services (AWS/GCP). Must have strong knowledge of microservices architecture and containerization (Docker, Kubernetes).",
        related_links: [{ link: "https://jobs.google.com/about/" }]
    },
    {
        category: "Software Engineer",
        title: "Frontend Developer (React)",
        company_name: "Creative Solutions",
        description: "We are looking for a skilled React Developer to build beautiful user interfaces. 3+ years of experience with React, Redux, and modern CSS frameworks is required.",
        related_links: [{ link: "https://jobs.google.com/about/" }]
    },
    {
        category: "Data Analyst",
        title: "Business Intelligence Analyst",
        company_name: "DataDriven Co.",
        description: "Responsible for creating insightful dashboards using Tableau and SQL. Must have a strong analytical mindset and experience in data warehousing and ETL processes.",
        related_links: [{ link: "https://jobs.google.com/about/" }]
    },
    {
        category: "Project Manager",
        title: "Technical Project Manager",
        company_name: "TechLead Pro",
        description: "Manage complex software development projects from start to finish. Requires strong experience with Agile/Scrum methodologies and excellent communication skills. PMP certification is a plus.",
        related_links: [{ link: "https://jobs.google.com/about/" }]
    },
    {
        category: "UX/UI Designer",
        title: "Senior UX Designer",
        company_name: "PixelPerfect Studios",
        description: "Lead the design of intuitive and engaging user experiences for our mobile and web applications. A strong portfolio showcasing your work in UX research, wireframing, and prototyping is essential.",
        related_links: [{ link: "https://jobs.google.com/about/" }]
    }
];

function findMockJobs(preferences) {
    const prefs = Array.isArray(preferences) ? preferences : [preferences];
    return mockJobDatabase.filter(job => prefs.includes(job.category));
}

function createPrompt(resumeText, jobListings) {

    const jobDetails = jobListings.map(job => ({
        title: job.title,
        company: job.company_name,
        description: job.description,
        apply_link: job.related_links?.[0]?.link
    }));

    return `
        You are an expert AI career advisor. Your task is to act as a recruiter and match a candidate's resume to a list of job openings.
        Analyze the candidate's resume and determine the best fit among the provided job listings.
        
        For each of the top 2-3 jobs that are the BEST match, provide the following in a clean, easy-to-read format:

        1.  **Job Title & Company**: e.g., "Software Engineer at Google"
        2.  **Match Score**: A percentage (0-100%) of how well the resume matches the job.
        3.  **Why it's a good match**: A brief, 2-3 sentence summary explaining why the candidate is a strong fit, referencing specific skills or experiences from their resume.
        4.  **Application Link**: The direct link to apply for the job.

        Do not analyze jobs that are a poor fit. Focus only on the top matches.

        --- CANDIDATE RESUME ---
        ${resumeText}

        --- JOB LISTINGS ---
        ${JSON.stringify(jobDetails, null, 2)}
    `;
}

async function callGeminiAPI(prompt) {

     const modelName = "gemini-1.5-pro-latest";  
    const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${GEMINI_API_KEY}`;

    const requestBody = {
        contents: [{ parts: [{ text: prompt }] }]
    };

    const response = await fetch(apiURL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorBody = await response.json();
        throw new Error(`API call failed: ${errorBody.error.message}`);
    }

    const data = await response.json();
    return data.candidates[0].content.parts[0].text;
}