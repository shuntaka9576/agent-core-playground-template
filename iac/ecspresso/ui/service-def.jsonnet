local ssmParams = import 'ssm-params.jsonnet';

{
  availabilityZoneRebalancing: 'DISABLED',
  capacityProviderStrategy: [
    {
      capacityProvider: 'FARGATE_SPOT',
      base: 0,
      weight: 1,
    },
  ],
  deploymentConfiguration: {
    deploymentCircuitBreaker: {
      enable: true,
      rollback: true,
    },
    maximumPercent: 200,
    minimumHealthyPercent: 50,
  },
  deploymentController: {
    type: 'ECS',
  },
  desiredCount: 1,
  enableECSManagedTags: false,
  enableExecuteCommand: true,
  healthCheckGracePeriodSeconds: 60,
  loadBalancers: [
    {
      containerName: 'streamlit',
      containerPort: 8501,
      targetGroupArn: ssmParams.ssm.ecs.targetGroupArn,
    },
  ],
  networkConfiguration: {
    awsvpcConfiguration: {
      assignPublicIp: 'ENABLED',
      securityGroups: [
        ssmParams.ssm.ecs.securityGroup,
      ],
      subnets: [
        ssmParams.ssm.ecs.subnetIdA,
        ssmParams.ssm.ecs.subnetIdB,
        ssmParams.ssm.ecs.subnetIdC,
      ],
    },
  },
  platformFamily: 'Linux',
  platformVersion: 'LATEST',
  propagateTags: 'NONE',
  schedulingStrategy: 'REPLICA',
}
