
const TEMPLATES = {
    blank: {
        subject: "",
        body: ""
    },

    welcome: {
        subject: "Welcome to CRM-360",
        body: `Hi {{contactName}},

Welcome to CRM-360.

Thank you for connecting with us.

We look forward to helping your organization streamline customer relationship management and improve sales productivity.

If you have any questions, feel free to contact us.

Best Regards,

{{senderName}}

CRM-360`
    },

    product_intro: {
        subject: "Introducing CRM-360",
        body: `Hi {{contactName}},

I hope you're doing well.

I'd like to introduce CRM-360, a complete CRM platform designed to manage leads, opportunities, customer interactions, quotations, and sales activities efficiently.

We would love to demonstrate how CRM-360 can benefit your organization.

Please let us know if you'd like to schedule a demo.

Best Regards,

{{senderName}}

CRM-360`
    },

    follow_up: {
        subject: "Following Up on Our Previous Conversation",
        body: `Hi {{contactName}},

I hope you're doing well.

I wanted to follow up regarding our previous discussion.

Please let us know if you have any questions or require additional information.

Looking forward to your response.

Best Regards,

{{senderName}}

CRM-360`
    },

    meeting_request: {
        subject: "Meeting Request",
        body: `Hi {{contactName}},

I hope you're doing well.

We would appreciate the opportunity to meet with you to discuss your business requirements and demonstrate how CRM-360 can help your organization.

Please let us know a suitable date and time.

Looking forward to meeting with you.

Best Regards,

{{senderName}}

CRM-360`
    },

    quote_follow_up: {
        subject: "Follow-up Regarding Your Quotation",
        body: `Hi {{contactName}},

I hope you're doing well.

I wanted to follow up regarding the quotation we shared.

Please let us know if you have any questions or if you require any modifications.

We look forward to hearing from you.

Best Regards,

{{senderName}}

CRM-360`
    },

    thank_you: {
        subject: "Thank You",
        body: `Hi {{contactName}},

Thank you for taking the time to connect with us.

We truly appreciate the opportunity to work with you.

If there is anything else we can assist you with, please don't hesitate to reach out.

Best Regards,

{{senderName}}

CRM-360`
    }
};

class EmailGenerator {

    async generate({ template, lead, sender }) {

        const selectedTemplate = TEMPLATES[template];

        if (!selectedTemplate) {
            throw new Error(
                `Email template '${template}' not found.`
            );
        }

        if (template === "blank") {
            throw new Error(
                "Blank Email template cannot be used for automatic sending."
            );
        }

        if (!lead?.contactName) {
            throw new Error(
                "Lead contact name is required."
            );
        }

        if (!sender?.name) {
            throw new Error(
                "Sender name is required."
            );
        }

        const replacements = {
            contactName: lead.contactName,
            senderName: sender.name
        };

        const resolve = (text) =>
            text.replace(
                /\{\{(\w+)\}\}/g,
                (match, key) => replacements[key] ?? match
            );

        const subject = resolve(selectedTemplate.subject);
        const body = resolve(selectedTemplate.body);

        if (!subject.trim() || !body.trim()) {
            throw new Error(
                "Email subject and body cannot be empty."
            );
        }

        if (/\{\{\w+\}\}/.test(subject + body)) {
            throw new Error(
                "Email contains unresolved template placeholders."
            );
        }

        return {
            subject,
            body
        };
    }

}

module.exports = new EmailGenerator();
