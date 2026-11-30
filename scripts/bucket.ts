import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
const client = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: true,
});
const Bucket = process.env.S3_BUCKET || "studio";
for (let attempt = 1; attempt <= 40; attempt++) {
  try {
    try {
      await client.send(new HeadBucketCommand({ Bucket }));
    } catch (e) {
      if (
        (e as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode !== 404
      )
        throw e;
      await client.send(new CreateBucketCommand({ Bucket }));
    }
    console.log("Private bucket ready");
    break;
  } catch (e) {
    if (attempt === 40) throw e;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
