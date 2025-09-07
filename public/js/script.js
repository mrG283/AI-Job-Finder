const analysisForm = document.getElementById("analysis-form");
const analyzeBtn = document.getElementById("analyze-btn");
const reportOutput = document.getElementById("report-output");
const loader = document.getElementById("loader");

analysisForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    analyzeBtn.disabled = true;
    analyzeBtn.textContent = 'Analyzing...';
    loader.classList.remove("hidden");
    reportOutput.textContent = "";

    const formData = new FormData(analysisForm);

    
    const selectedPreferences = Array.from(document.getElementById('job-preferences').selectedOptions).map(option => option.value);
    

    formData.delete('jobPreferences');
    selectedPreferences.forEach(pref => {
        formData.append('jobPreferences', pref);
    });

    try {
        const response = await fetch('/analyze', {
            method: 'POST',
            body: formData,
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'Something went wrong on the server.');
        }

        displayResult(result.report);

    } catch (error) {
        console.error("Error:", error);
        reportOutput.textContent = `An error occurred: ${error.message}`;
    } finally {
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = 'Find & Analyze Jobs';
        loader.classList.add("hidden");
    }
});

function displayResult(resultText) {
    reportOutput.textContent = resultText;
}