import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const QWEN_API_KEY = process.env.QWEN_API_KEY;
const QWEN_BASE_URL = process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const QWEN_MODEL = process.env.QWEN_MODEL || 'qwen-plus';

/**
 * Call the Qwen chat completion API.
 * @param {Array} messages - Chat history messages.
 * @param {Object} options - Additional API options (like response_format).
 * @returns {Promise<Object>} - The API response data.
 */
async function callQwen(messages, options = {}) {
  if (!QWEN_API_KEY || QWEN_API_KEY === 'mock') {
    throw new Error('QWEN_API_KEY is not configured.');
  }

  try {
    const response = await axios.post(
      `${QWEN_BASE_URL}/chat/completions`,
      {
        model: QWEN_MODEL,
        messages: messages,
        ...options
      },
      {
        headers: {
          'Authorization': `Bearer ${QWEN_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );
    return response.data;
  } catch (error) {
    console.error('Qwen API Error:', error.response?.data || error.message);
    throw new Error(error.response?.data?.error?.message || error.message);
  }
}

/**
 * Analyzes a raw customer inquiry email, extracts specifications, and estimates effort.
 * @param {string} rawQuery - The customer email body.
 * @param {Array} servicesCatalog - The list of available services with rates.
 * @returns {Promise<Object>} - Parsed JSON object.
 */
export async function analyzeInquiry(rawQuery, servicesCatalog) {
  // Mock fallback mode if API key is not configured
  if (!QWEN_API_KEY || QWEN_API_KEY === 'mock') {
    console.log('QWEN_API_KEY not found or set to "mock". Using mock analyzer...');
    const queryLower = rawQuery.toLowerCase();

    if (queryLower.includes('landing page') || queryLower.includes('saas product')) {
      return {
        isAmbiguous: false,
        missingFields: [],
        clarificationDraft: null,
        extractedDetails: {
          title: "SaaS Landing Page Development",
          projectSummary: "A modern, mobile-friendly landing page for a SaaS product featuring a hero section, pricing table, and a lead capture contact form.",
          budget: 1500,
          deadline: "2 weeks",
          modules: [
            { serviceId: "ui_ux_design", estimatedHours: 8, rationale: "Figma wireframes and design prototype for mobile and desktop." },
            { serviceId: "frontend_dev", estimatedHours: 16, rationale: "Responsive HTML/CSS coding and frontend interactive elements." },
            { serviceId: "devops_deployment", estimatedHours: 4, rationale: "Domain configuration and hosting setup on Alibaba Cloud." }
          ]
        }
      };
    } else if (queryLower.includes('e-commerce') || queryLower.includes('shopping cart') || queryLower.includes('stripe')) {
      return {
        isAmbiguous: false,
        missingFields: [],
        clarificationDraft: null,
        extractedDetails: {
          title: "E-Commerce Web Application",
          projectSummary: "A custom e-commerce solution including a product catalog, functional shopping cart, secure user authentication, database order tracking, and Stripe payment integration.",
          budget: 5000,
          deadline: "6 weeks",
          modules: [
            { serviceId: "ui_ux_design", estimatedHours: 16, rationale: "Design mockups for shop, cart, checkout and profile pages." },
            { serviceId: "frontend_dev", estimatedHours: 35, rationale: "Interactive React components, cart state management, and Stripe frontend elements." },
            { serviceId: "backend_dev", estimatedHours: 30, rationale: "Server-side order processing, payment webhooks, and secure login endpoints." },
            { serviceId: "db_setup", estimatedHours: 12, rationale: "Designing schema for users, products, orders, and transaction logs." },
            { serviceId: "third_party_integration", estimatedHours: 10, rationale: "Stripe payment gateway integration and verification." },
            { serviceId: "devops_deployment", estimatedHours: 8, rationale: "Docker containerization and container deployment on ECS." }
          ]
        }
      };
    } else if (queryLower.includes('migrate') || queryLower.includes('migration')) {
      return {
        isAmbiguous: true,
        missingFields: [
          "Source database engine and size",
          "Target database service in Alibaba Cloud (e.g. ApsaraDB RDS)",
          "Acceptable downtime window and data security requirements"
        ],
        clarificationDraft: "Dear Client,\n\nThank you for reaching out to QuotePilot regarding your cloud migration. In order for our engineering team to provide a precise cost estimate, could you kindly clarify:\n\n1. What is the source database engine (e.g., MySQL, PostgreSQL) and approximate size?\n2. Which Alibaba Cloud database service are you targeting?\n3. What is the maximum acceptable downtime window for this migration?\n\nBest regards,\nQuotePilot Sales Team",
        extractedDetails: null
      };
    } else {
      // Default fallback
      return {
        isAmbiguous: false,
        missingFields: [],
        clarificationDraft: null,
        extractedDetails: {
          title: "Custom Web Application",
          projectSummary: "A custom software development project tailored to the client's business requirements.",
          budget: 3000,
          deadline: "4 weeks",
          modules: [
            { serviceId: "frontend_dev", estimatedHours: 20, rationale: "Developing the user interface based on requirements." },
            { serviceId: "backend_dev", estimatedHours: 20, rationale: "Implementing server-side business rules and API endpoints." }
          ]
        }
      };
    }
  }

  // Real Qwen API Call
  const systemPrompt = `You are QuotePilot, an AI Sales Engineering Agent.
Your task is to analyze a raw customer inquiry email and extract structured project requirements.

Available Service Catalog:
${JSON.stringify(servicesCatalog, null, 2)}

You MUST respond with a valid JSON object matching this schema:
{
  "isAmbiguous": boolean, // true if there is not enough information to estimate hours for at least 2 services, or if the requirements are extremely vague.
  "missingFields": ["string"], // list of critical missing details needed to provide a precise estimate. Empty array if none.
  "clarificationDraft": "string", // A polite, professional email draft to the client asking for the missingFields. Null if isAmbiguous is false.
  "extractedDetails": {
    "title": "string", // Short descriptive title for the project
    "projectSummary": "string", // A 2-3 sentence summary of the project scope based on the email
    "budget": number, // Extracted budget as number, or null if not mentioned
    "deadline": "string", // Extracted timeline/deadline, or null if not mentioned
    "modules": [
      {
        "serviceId": "string", // MUST match one of the IDs in the Service Catalog
        "estimatedHours": number, // Realistic estimation of hours needed (between 5 and 150 hours based on complexity)
        "rationale": "string" // Reason for this estimation based on client query
      }
    ]
  }
}

Ensure that:
1. "serviceId" values exactly match the IDs from the Service Catalog.
2. If the user's inquiry is very short (e.g. "I want a database migration"), mark "isAmbiguous" as true, list the missing fields (e.g., source database size, cloud target, downtime tolerance), and draft a clarification email.
3. If the user's inquiry is clear enough to estimate, set "isAmbiguous" to false and estimate realistic hours for the relevant services.

Respond ONLY with the raw JSON string. Do not include markdown codeblocks (\`\`\`json ... \`\`\`).`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Please analyze this customer inquiry:\n\n"${rawQuery}"` }
  ];

  const response = await callQwen(messages, {
    response_format: { type: 'json_object' }
  });

  const content = response.choices[0].message.content.trim();
  try {
    return JSON.parse(content);
  } catch (e) {
    console.error('Failed to parse Qwen JSON response:', content);
    throw new Error('Invalid JSON returned by Qwen API');
  }
}

/**
 * Drafts the final proposal email response for the client.
 * @param {string} rawQuery - Original client inquiry.
 * @param {Object} extractedDetails - The parsed requirements.
 * @param {Object} quoteDetails - The calculated financial breakdown (totals, discount, etc.).
 * @returns {Promise<string>} - Drafted email body.
 */
export async function draftProposalEmail(rawQuery, extractedDetails, quoteDetails) {
  if (!QWEN_API_KEY || QWEN_API_KEY === 'mock') {
    return `Dear ${extractedDetails.clientName || 'Valued Client'},\n\nThank you for reaching out to QuotePilot. We have reviewed your request for the "${extractedDetails.title}" project.\n\nWe are pleased to submit our formal proposal. Our team has prepared an estimate for a total of $${quoteDetails.netTotal.toLocaleString()} based on your requirements. We have applied a ${quoteDetails.discount}% discount to better align with your budget.\n\nHere is a quick summary of the scope:\n${quoteDetails.breakdown.map(b => `- ${b.name}: ${b.hours} hrs ($${b.subtotal.toLocaleString()})`).join('\n')}\n\nWe have generated a formal PDF Proposal and attached it to this email. \n\nCould we schedule a brief 15-minute call next week to review these details and align on the next steps?\n\nBest regards,\nQuotePilot Sales Agent`;
  }

  const systemPrompt = `You are QuotePilot, a professional Sales Agent.
Your job is to write a highly professional, persuasive, and clear sales email replying to the client's inquiry.
The proposal details have been calculated and are provided below.

Client Name: ${extractedDetails.clientName || 'Valued Client'}
Project Title: ${extractedDetails.title}
Gross Total Cost: $${quoteDetails.grossTotal.toLocaleString()}
Discount Applied: ${quoteDetails.discount}% (-$${quoteDetails.discountAmount.toLocaleString()})
Net Total Cost: $${quoteDetails.netTotal.toLocaleString()}
Estimated Timeline/Deadline: ${extractedDetails.deadline || 'TBD'}

Detailed Breakdown:
${quoteDetails.breakdown.map(b => `- ${b.name}: ${b.hours} hours ($${b.subtotal.toLocaleString()})`).join('\n')}

Guidelines:
1. Maintain a warm, professional, and confident tone.
2. Outline the scope of work briefly (mentioning the modules we estimated).
3. State the total cost and timeline clearly. Mention that a PDF copy of the formal Proposal is attached.
4. Call to action: Propose a quick 15-minute discovery call to align on details.
5. Sign off as "QuotePilot Sales Agent".

Respond ONLY with the email body text. Do not include markdown codeblocks or other intro/outro comments.`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Original client inquiry:\n"${rawQuery}"\n\nGenerate the email response:` }
  ];

  const response = await callQwen(messages);
  return response.choices[0].message.content.trim();
}
