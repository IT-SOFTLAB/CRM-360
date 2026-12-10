const EmailService = require("../services/emailService");
const { getOutlookTokens } = require("../../services/graphService");
const prisma = require("../../config/prisma");
const EmailGenerator = require("../services/emailGenerator.service");
const EmailReader = require("../services/emailReader.service");
const AuthorizationService = require("../services/authorization.service");

module.exports = {

    //----------------------------------------------------
    // Unread Emails
    //----------------------------------------------------

    async unread(req) {

        const outlook =
            await getOutlookTokens(req);

        if (!outlook?.accessToken) {

            return {
                success: false,
                requiresOutlook: true,
                message: "Please connect Outlook."
            };

        }

        const emails =
            await EmailReader.unread(
                outlook.accessToken
            );

        let message = "";

        if (emails && emails.length > 0) {

            message =
                `You have ${emails.length} unread email(s):\n\n` +

                emails.map(e => {

                    const sender =
                        e.from?.emailAddress?.name ||
                        e.from?.emailAddress?.address ||
                        "Unknown Sender";

                    const date =
                        new Date(
                            e.receivedDateTime
                        ).toLocaleString();

                    return `From: ${sender}
Subject: ${e.subject || "(No Subject)"}
Preview: ${e.bodyPreview || "(No body preview)"}
Received: ${date}`;

                }).join("\n\n---\n\n");

        } else {

            message =
                "You have no unread emails.";

        }

        return {

            success: true,

            message,

            emails

        };

    },


    //----------------------------------------------------
    // Draft Email
    //----------------------------------------------------

      async draft(params, req) {

        if (!req?.user?.organizationId) {
            return {
                success: false,
                message: "Organization access is required."
            };
        }

        const organizationId = req.user.organizationId;

        const { to, lead, template } = params || {};

        if (!template) {
            return {
                success: false,
                message: "Please select an email template."
            };
        }

        let recipient = to;
        let targetLead = null;

        // Find lead by contact name
        if (lead) {

            const leadWhere = {
                contactName: {
                    equals: lead,
                    mode: "insensitive"
                },
                organizationId
            };

            Object.assign(
                leadWhere,
                AuthorizationService.leadFilter(req.user)
            );

            targetLead = await prisma.lead.findFirst({
                where: leadWhere
            });

            if (!targetLead) {
                return {
                    success: false,
                    message: `Lead '${lead}' not found or you do not have access.`
                };
            }

            recipient = targetLead.email;

        } else if (recipient) {

            // Find lead by email
            const emailWhere = {
                email: {
                    equals: recipient,
                    mode: "insensitive"
                },
                organizationId
            };

            Object.assign(
                emailWhere,
                AuthorizationService.leadFilter(req.user)
            );

            targetLead = await prisma.lead.findFirst({
                where: emailWhere
            });
        }

        // Non-blank templates require a CRM lead
        if (template !== "blank" && !targetLead) {
            return {
                success: false,
                message: "A matching CRM lead is required for this template."
            };
        }

        if (targetLead && !targetLead.email && recipient !== undefined) {
            return {
                success: false,
                message: "The selected lead does not have an email address."
            };
        }

        // Generate selected template
        let generatedEmail;

        try {
            generatedEmail = await EmailGenerator.generate({
                template,
                lead: targetLead,
                sender: req.user,
                allowBlank: true
            });
        } catch (error) {
            return {
                success: false,
                message: error.message || "Unable to generate email draft."
            };
        }

        // Outlook token
        const outlook = await getOutlookTokens(req);

        if (!outlook?.accessToken) {
            return {
                success: false,
                message: "Outlook is not connected."
            };
        }

        // Create Outlook draft
        return await EmailService.createDraft(
            outlook.accessToken,
            {
                to: recipient,
                subject: generatedEmail.subject,
                body: generatedEmail.body
            }
        );
    },


    //----------------------------------------------------
    // Send Email
    //----------------------------------------------------

  
    async send(params, req) {

        if (!req?.user?.organizationId) {
            return {
                success: false,
                message: "Organization access is required."
            };
        }

        const organizationId = req.user.organizationId;

        const {
            to,
            lead,
            template
        } = params;

        let recipient = to;
        let targetLead = null;

        // Find lead by contact name
        if (lead) {

            const leadWhere = {
                contactName: {
                    equals: lead,
                    mode: "insensitive"
                },
                organizationId
            };

            Object.assign(
                leadWhere,
                AuthorizationService.leadFilter(req.user)
            );

            targetLead = await prisma.lead.findFirst({
                where: leadWhere
            });

            if (!targetLead) {
                return {
                    success: false,
                    message: `Lead '${lead}' not found or you do not have access.`
                };
            }

            recipient = targetLead.email;

        } else if (recipient) {

            // Find lead by email
            const emailWhere = {
                email: {
                    equals: recipient,
                    mode: "insensitive"
                },
                organizationId
            };

            Object.assign(
                emailWhere,
                AuthorizationService.leadFilter(req.user)
            );

            targetLead = await prisma.lead.findFirst({
                where: emailWhere
            });
        }

        // Validate recipient
        if (!recipient || !recipient.trim()) {
            return {
                success: false,
                message: "Recipient email is required."
            };
        }

        // Require an existing CRM lead for template personalization
        if (!targetLead) {
            return {
                success: false,
                message: "A matching CRM lead is required to personalize this email."
            };
        }

        if (!targetLead.email) {
            return {
                success: false,
                message: "The selected lead does not have an email address."
            };
        }

        // Generate email from the selected CRM template
        let generatedEmail;

        try {
            generatedEmail = await EmailGenerator.generate({
                template,
                lead: targetLead,
                sender: req.user
            });
        } catch (error) {
            return {
                success: false,
                message: error.message || "Unable to generate email."
            };
        }

        // Validate generated content
        if (
            !generatedEmail?.subject?.trim() ||
            !generatedEmail?.body?.trim()
        ) {
            return {
                success: false,
                message: "Email subject and body cannot be empty. Email was not sent."
            };
        }

        // Outlook token
        const outlook = await getOutlookTokens(req);

        if (!outlook?.accessToken) {
            return {
                success: false,
                message: "Outlook is not connected."
            };
        }

        // Send completed email
        return await EmailService.send(
            outlook.accessToken,
            {
                to: recipient,
                subject: generatedEmail.subject,
                body: generatedEmail.body
            }
        );
    }


};