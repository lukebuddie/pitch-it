import { NextResponse } from "next/server";
import { Resend } from "resend";

const resendApiKeyEnv = process.env.RESEND_API_KEY;
const fromEmailEnv = process.env.RESEND_FROM_EMAIL;

if (!resendApiKeyEnv) {
  throw new Error("Missing RESEND_API_KEY in environment.");
}

if (!fromEmailEnv) {
  throw new Error("Missing RESEND_FROM_EMAIL in environment.");
}

const resendApiKey = resendApiKeyEnv;
const fromEmail = fromEmailEnv;

const resend = new Resend(resendApiKey);

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      founderEmail?: string;
      vcName?: string;
      firmName?: string;
    };

    const founderEmail = body.founderEmail?.trim();
    const vcName = body.vcName?.trim();
    const firmName = body.firmName?.trim();

    if (!founderEmail || !vcName || !firmName) {
      return NextResponse.json(
        { error: "founderEmail, vcName, and firmName are required." },
        { status: 400 }
      );
    }

    const subject = "Investor Interest in Your Pitch";
    const message = `${vcName} from ${firmName} is interested in your pitch!`;

    const { error } = await resend.emails.send({
      from: fromEmail,
      to: founderEmail,
      subject,
      text: message,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send intro email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
