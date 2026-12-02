import dns from 'node:dns';
dns.setServers(['8.8.8.8']);

import mongoose from 'mongoose';
import { connectDatabase, transaction } from '../src/config/database.js';
import { Organization } from '../src/models/index.js';
import { createFixtures } from './fixtures.js';

const password = process.env.SAMPLE_ACCOUNT_PASSWORD;
const sampleSlugs = ['nexora', 'byteforge'];

try {
  if (process.env.CONFIRM_SAMPLE_SEED !== 'YES') {
    throw new Error(
      'Safety check failed. Set CONFIRM_SAMPLE_SEED=YES to continue.'
    );
  }

  if (!password || password.length < 12) {
    throw new Error(
      'SAMPLE_ACCOUNT_PASSWORD must be at least 12 characters long.'
    );
  }

  await connectDatabase();

  const existing = await Organization.find({
    slug: { $in: sampleSlugs }
  }).select('slug');

  if (existing.length > 0) {
    throw new Error(
      `Sample organization already exists: ${
        existing.map(org => org.slug).join(', ')
      }. No sample data was added.`
    );
  }

  const result = await transaction(session =>
    createFixtures({ password, session })
  );

  console.log('\nSample data created successfully.');
  console.log('Existing Super Admin was not created or modified.');
  console.log(`Organizations created: ${result.organizations.length}`);

  for (const org of result.organizations) {
    console.log(`\n${org.organization.name}`);
    console.log('------------------------------');

    for (const user of Object.values(org.users)) {
      console.log(`${user.role}: ${user.email}`);
    }
  }

  console.log(
    '\nAll sample accounts use the password supplied through SAMPLE_ACCOUNT_PASSWORD.'
  );
} catch (error) {
  console.error('\nSample data import stopped:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}
