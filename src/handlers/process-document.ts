
import type { SQSHandler } from "aws-lambda";
import { env } from "../config/env";
import { getObjectInfo } from "../services/s3.service";
import { markDocumentUploaded } from "../services/dynamodb.service";

export const handler: SQSHandler = async (event) => {
    for (const record of event.Records) {
        // The SQS message body contains the S3 event notification.
        const s3Event = JSON.parse(record.body);

        // Ignore S3 test notification
        if (s3Event.Event === "s3:TestEvent") {
            console.log("Ignoring S3 test event");
            continue;
        }

        if (!Array.isArray(s3Event.Records)) {
            throw new Error("Invalid S3 event notification");
        }

        for (const s3Record of s3Event.Records) {
            const bucketName = s3Record.s3.bucket.name;

            // Ignore notifications for unexpected buckets.
            if (bucketName !== env.S3_BUCKET_NAME) {
                throw new Error(`Unexpected S3 bucket: ${bucketName}`);
            }

            // S3 event object keys are URL encoded.
            const s3Key = decodeURIComponent(
                s3Record.s3.object.key.replace(/\+/g, " ")
            );

            const keyParts = s3Key.split("/");

            if (keyParts.length < 3 || keyParts[0] !== "documents") {
                throw new Error(`Invalid document S3 key: ${s3Key}`);
            }

            const documentId = keyParts[1];

            console.log("Processing document:", documentId);
            console.log("S3 key:", s3Key);

            // Verify that the object exists and get its actual size.
            const objectInfo = await getObjectInfo(s3Key);

            if (!objectInfo) {
                throw new Error(`S3 object not found: ${s3Key}`);
            }

            // Update the existing DynamoDB document record.
            await markDocumentUploaded(documentId, objectInfo.size);

            console.log("Document successfully processed:", documentId);
        }
    }
};
