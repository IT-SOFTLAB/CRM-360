const { getGraphClient } = require("../../services/graphService");

class EmailService {

    async draft({ subject, body }) {
        return {
            success: true,
            draft: { subject, body }
        };
    }

    async createDraft(accessToken, email) {

        if (!accessToken) {
            return { success: false, message: "Outlook access token is required." };
        }

        if (!email || typeof email !== "object") {
            return { success: false, message: "Email details are required." };
        }

        const { to, subject, body } = email;

        if (to && (
            typeof to !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())
        )) {
            return { success: false, message: "Please provide a valid recipient email address." };
        }

        const client = getGraphClient(accessToken);

        const draft = await client.api("/me/messages").post({
            subject: subject || "",
            body: {
                contentType: "HTML",
                content: body || ""
            },
            toRecipients: to ? [
                {
                    emailAddress: {
                        address: to.trim()
                    }
                }
            ] : []
        });

        return {
            success: true,
            message: "Draft created successfully in Outlook.",
            data: draft
        };
    }

    async send(accessToken, email) {

        if (!accessToken) {
            return { success: false, message: "Outlook access token is required." };
        }

        if (!email || typeof email !== "object") {
            return { success: false, message: "Email details are required." };
        }

        const { to, subject, body } = email;

        if (
            typeof to !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())
        ) {
            return { success: false, message: "Please provide a valid recipient email address." };
        }

        if (typeof subject !== "string" || !subject.trim()) {
            return { success: false, message: "Email subject cannot be empty." };
        }

        if (typeof body !== "string" || !body.trim()) {
            return { success: false, message: "Email body cannot be empty." };
        }

        const client = getGraphClient(accessToken);

        await client.api("/me/sendMail").post({
            message: {
                subject: subject.trim(),
                body: {
                    contentType: "HTML",
                    content: body
                },
                toRecipients: [
                    {
                        emailAddress: {
                            address: to.trim()
                        }
                    }
                ]
            }
        });

        return {
            success: true,
            message: "Email sent successfully."
        };
    }
}

module.exports = new EmailService();
