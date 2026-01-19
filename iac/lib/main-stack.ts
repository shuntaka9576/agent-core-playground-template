import * as cdk from "aws-cdk-lib";
import { CfnOutput } from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";

import type { AppParameter } from "./config.js";
import { AgentCoreConstruct } from "./constructs/agent-core-construct.js";
import { NetworkConstruct } from "./constructs/network-construct.js";
import { UiServerConstruct } from "./constructs/ui-server-construct.js";

export interface MainStackProps extends cdk.StackProps {
  config: AppParameter;
}

export class MainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: MainStackProps) {
    super(scope, id, props);

    const { config } = props;
    const physicalPrefix = `${config.stageName.short}-${config.projectName.short}`;

    // Network
    const networkConstruct = new NetworkConstruct(this, "Network");

    // AgentCore
    const agentCoreConstruct = new AgentCoreConstruct(this, "AgentCore", {
      ssmParameterName: config.ssm.agentCore.runtimeArn,
    });

    // HostedZone (SSMパラメータから取得)
    const hostedZoneId = ssm.StringParameter.valueForStringParameter(
      this,
      config.ssm.globalDns.hostedZoneId,
    );
    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, "ImportedHostedZone", {
      hostedZoneId,
      zoneName: config.fqdn,
    });

    // Certificate (SSMパラメータから取得)
    const certificateArn = ssm.StringParameter.valueForStringParameter(
      this,
      config.ssm.tokyo.certificateArn,
    );
    const certificate = acm.Certificate.fromCertificateArn(
      this,
      "ImportedCertificate",
      certificateArn,
    );

    // UI Server
    const uiServerConstruct = new UiServerConstruct(this, "UiServer", {
      projectName: physicalPrefix,
      vpc: networkConstruct.vpc,
      agentRuntimeArnSsmParam: config.ssm.agentCore.runtimeArn,
      hostedZone,
      certificate,
      domainName: config.domain.ui,
      ssmParameters: config.ssm.ecs,
    });

    // Outputs
    new CfnOutput(this, "AgentRuntimeArn", {
      value: agentCoreConstruct.agentRuntimeArn,
      description: "AgentCore Runtime ARN",
    });

    new CfnOutput(this, "EcrRepositoryUri", {
      value: uiServerConstruct.ecrRepository.repositoryUri,
      description: "ECR Repository URI for UI",
    });

    new CfnOutput(this, "AlbDnsName", {
      value: uiServerConstruct.alb.loadBalancerDnsName,
      description: "ALB DNS Name",
    });

    new CfnOutput(this, "UiUrl", {
      value: `https://${config.domain.ui}`,
      description: "UI URL",
    });
  }
}
