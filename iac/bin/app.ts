#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";

import { getConfig } from "../lib/config.js";
import { DeployRoleStack } from "../lib/deploy-role-stack.js";
import { GlobalDnsStack } from "../lib/global-dns-stack.js";
import { MainStack } from "../lib/main-stack.js";
import { TokyoCertificateStack } from "../lib/tokyo-certificate-stack.js";

const REGIONS = {
  TOKYO: "ap-northeast-1",
} as const;

const app = new cdk.App();

// Get stage name from context (e.g., `cdk deploy -c stageName=dev`)
const stageName = app.node.tryGetContext("stageName");
if (!stageName) {
  throw new Error("stageName context is required. Use: cdk deploy -c stageName=dev");
}

const config = getConfig(stageName);
const stackPrefix = `${config.stageName.short}-${config.projectName.short}`;

// GlobalDnsStack (ap-northeast-1) - Route53 HostedZone
const globalDnsStack = new GlobalDnsStack(app, `${stackPrefix}-global-dns`, {
  env: {
    account: config.cdkEnv.account,
    region: REGIONS.TOKYO,
  },
  domainName: config.fqdn,
  hostedZoneIdParameterName: config.ssm.globalDns.hostedZoneId,
});

// TokyoCertificateStack (ap-northeast-1) - ACM Certificate for ALB
const certStack = new TokyoCertificateStack(app, `${stackPrefix}-cert`, {
  env: {
    account: config.cdkEnv.account,
    region: REGIONS.TOKYO,
  },
  domainName: config.fqdn,
  hostedZoneIdParameterName: config.ssm.globalDns.hostedZoneId,
  certificateArnParameterName: config.ssm.tokyo.certificateArn,
});
certStack.addDependency(globalDnsStack);

// DeployRoleStack (ap-northeast-1) - GitHub Actions IAM Role
new DeployRoleStack(app, `${stackPrefix}-deploy-role`, {
  env: {
    account: config.cdkEnv.account,
    region: REGIONS.TOKYO,
  },
  projectName: config.projectName.long,
  gitHubOwner: config.github.owner,
  gitHubRepo: config.github.repo,
});

// MainStack (ap-northeast-1) - Main application resources
const mainStack = new MainStack(app, `${stackPrefix}-main`, {
  env: {
    account: config.cdkEnv.account,
    region: REGIONS.TOKYO,
  },
  config,
});
mainStack.addDependency(globalDnsStack);
mainStack.addDependency(certStack);

app.synth();
