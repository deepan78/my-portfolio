document.addEventListener("DOMContentLoaded", function () {

    const form = document.getElementById("visitor-message-form");

    if (!form) return;

    const submitButton = document.getElementById("visitor-submit-button");
    const statusMessage = document.getElementById("visitor-form-status");

    /*
     * REPLACE THESE THREE VALUES
     * WITH YOUR EMAILJS DASHBOARD VALUES.
     */

    const EMAILJS_PUBLIC_KEY = "YOUR_PUBLIC_KEY";
    const EMAILJS_SERVICE_ID = "YOUR_SERVICE_ID";
    const EMAILJS_TEMPLATE_ID = "YOUR_TEMPLATE_ID";

    function showStatus(message, type) {
        statusMessage.textContent = message;
        statusMessage.className = "form-status " + type;
    }

    form.addEventListener("submit", async function (event) {

        event.preventDefault();

        // Basic spam protection
        const websiteField = document.getElementById("website");

        if (websiteField && websiteField.value.trim() !== "") {
            return;
        }

        if (
            EMAILJS_PUBLIC_KEY === "YOUR_PUBLIC_KEY" ||
            EMAILJS_SERVICE_ID === "YOUR_SERVICE_ID" ||
            EMAILJS_TEMPLATE_ID === "YOUR_TEMPLATE_ID"
        ) {
            showStatus(
                "The message service has not been configured yet.",
                "error"
            );
            return;
        }

        if (!form.reportValidity()) return;

        submitButton.disabled = true;
        submitButton.textContent = "Sending...";

        showStatus("Sending your message...", "");

        try {

            if (!window.emailjs) {
                throw new Error("Email service could not be loaded.");
            }

            await window.emailjs.sendForm(
                EMAILJS_SERVICE_ID,
                EMAILJS_TEMPLATE_ID,
                form,
                {
                    publicKey: EMAILJS_PUBLIC_KEY
                }
            );

            showStatus(
                "Your message was sent successfully. Thank you!",
                "success"
            );

            form.reset();

        } catch (error) {

            console.error("Email sending error:", error);

            showStatus(
                "Unable to send your message. Please try again or email me directly.",
                "error"
            );

        } finally {

            submitButton.disabled = false;
            submitButton.innerHTML = 'Send Message <span aria-hidden="true">→</span>';

        }

    });

});