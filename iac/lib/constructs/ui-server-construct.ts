import * as cdk from "aws-cdk-lib";
import { RemovalPolicy } from "aws-cdk-lib";
import type * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecr from "aws-cdk-lib/aws-ecr";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as iam from "aws-cdk-lib/aws-iam";
import * as logs from "aws-cdk-lib/aws-logs";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as route53Targets from "aws-cdk-lib/aws-route53-targets";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

export interface UiServerConstructProps {
  projectName: string;
  vpc: ec2.IVpc;
  agentRuntimeArnSsmParam: string;
  hostedZone?: route53.IHostedZone;
  certificate?: acm.ICertificate;
  domainName?: string;
  ssmParameters: {
    clusterName: string;
    subnetIdA: string;
    subnetIdB: string;
    subnetIdC: string;
    securityGroup: string;
    targetGroupArn: string;
    taskExecutionRoleArn: string;
    taskRoleArn: string;
    ecrRepositoryUri: string;
    logGroupName: string;
  };
}

export class UiServerConstruct extends Construct {
  public readonly alb: elbv2.ApplicationLoadBalancer;
  public readonly ecrRepository: ecr.Repository;

  constructor(scope: Construct, id: string, props: UiServerConstructProps) {
    super(scope, id);

    const stack = cdk.Stack.of(this);

    // ECR Repository
    this.ecrRepository = new ecr.Repository(this, "EcrRepository", {
      repositoryName: `${props.projectName}-ui`,
      removalPolicy: RemovalPolicy.DESTROY,
      emptyOnDelete: true,
    });

    // ECS Cluster
    const ecsCluster = new ecs.Cluster(this, "EcsCluster", {
      vpc: props.vpc,
      clusterName: `${props.projectName}-ui`,
    });

    // ALB Security Group
    const albSecurityGroup = new ec2.SecurityGroup(this, "AlbSecurityGroup", {
      vpc: props.vpc,
      description: "Security group for Streamlit UI ALB",
      allowAllOutbound: true,
    });
    albSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), "Allow HTTP");
    albSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(443), "Allow HTTPS");

    // ECS Task Security Group
    const ecsSecurityGroup = new ec2.SecurityGroup(this, "EcsSecurityGroup", {
      vpc: props.vpc,
      description: "Security group for Streamlit UI ECS tasks",
      allowAllOutbound: true,
    });
    ecsSecurityGroup.addIngressRule(albSecurityGroup, ec2.Port.tcp(8501), "Allow traffic from ALB");

    // ALB
    this.alb = new elbv2.ApplicationLoadBalancer(this, "Alb", {
      vpc: props.vpc,
      internetFacing: true,
      securityGroup: albSecurityGroup,
      loadBalancerName: `${props.projectName}-ui`,
    });

    // Target Group
    const targetGroup = new elbv2.ApplicationTargetGroup(this, "TargetGroup", {
      vpc: props.vpc,
      port: 8501,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: "/_stcore/health",
        healthyHttpCodes: "200",
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
      },
    });

    // HTTP Listener (redirect to HTTPS if certificate exists)
    if (props.certificate) {
      this.alb.addListener("HttpListener", {
        port: 80,
        defaultAction: elbv2.ListenerAction.redirect({
          protocol: "HTTPS",
          port: "443",
          permanent: true,
        }),
      });

      this.alb.addListener("HttpsListener", {
        port: 443,
        certificates: [props.certificate],
        defaultTargetGroups: [targetGroup],
      });
    } else {
      this.alb.addListener("HttpListener", {
        port: 80,
        defaultTargetGroups: [targetGroup],
      });
    }

    // Route53 A Record
    if (props.hostedZone && props.domainName) {
      new route53.ARecord(this, "AliasRecord", {
        zone: props.hostedZone,
        recordName: props.domainName,
        target: route53.RecordTarget.fromAlias(new route53Targets.LoadBalancerTarget(this.alb)),
      });
    }

    // ECS Task Execution Role
    const taskExecutionRole = new iam.Role(this, "TaskExecutionRole", {
      assumedBy: new iam.ServicePrincipal("ecs-tasks.amazonaws.com"),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName("service-role/AmazonECSTaskExecutionRolePolicy"),
      ],
    });

    // ECS Task Role
    const taskRole = new iam.Role(this, "TaskRole", {
      assumedBy: new iam.ServicePrincipal("ecs-tasks.amazonaws.com"),
    });
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [
          `arn:aws:ssm:${stack.region}:${stack.account}:parameter${props.agentRuntimeArnSsmParam}`,
        ],
      }),
    );
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["bedrock-agentcore:InvokeAgentRuntime"],
        resources: ["*"],
      }),
    );

    // CloudWatch Logs
    const logGroup = new logs.LogGroup(this, "LogGroup", {
      logGroupName: `/ecs/${props.projectName}-ui`,
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_WEEK,
    });

    // SSM Parameters for ecspresso
    new ssm.StringParameter(this, "SsmClusterName", {
      parameterName: props.ssmParameters.clusterName,
      stringValue: ecsCluster.clusterName,
    });

    const publicSubnets = props.vpc.publicSubnets;
    new ssm.StringParameter(this, "SsmSubnetIdA", {
      parameterName: props.ssmParameters.subnetIdA,
      stringValue: publicSubnets[0].subnetId,
    });
    new ssm.StringParameter(this, "SsmSubnetIdB", {
      parameterName: props.ssmParameters.subnetIdB,
      stringValue: publicSubnets[1].subnetId,
    });
    new ssm.StringParameter(this, "SsmSubnetIdC", {
      parameterName: props.ssmParameters.subnetIdC,
      stringValue: publicSubnets[2].subnetId,
    });

    new ssm.StringParameter(this, "SsmSecurityGroup", {
      parameterName: props.ssmParameters.securityGroup,
      stringValue: ecsSecurityGroup.securityGroupId,
    });

    new ssm.StringParameter(this, "SsmTargetGroupArn", {
      parameterName: props.ssmParameters.targetGroupArn,
      stringValue: targetGroup.targetGroupArn,
    });

    new ssm.StringParameter(this, "SsmTaskExecutionRoleArn", {
      parameterName: props.ssmParameters.taskExecutionRoleArn,
      stringValue: taskExecutionRole.roleArn,
    });

    new ssm.StringParameter(this, "SsmTaskRoleArn", {
      parameterName: props.ssmParameters.taskRoleArn,
      stringValue: taskRole.roleArn,
    });

    new ssm.StringParameter(this, "SsmEcrRepositoryUri", {
      parameterName: props.ssmParameters.ecrRepositoryUri,
      stringValue: this.ecrRepository.repositoryUri,
    });

    new ssm.StringParameter(this, "SsmLogGroupName", {
      parameterName: props.ssmParameters.logGroupName,
      stringValue: logGroup.logGroupName,
    });
  }
}
