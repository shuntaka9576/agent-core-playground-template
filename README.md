# agent-core-playground

## 構成

![img](docs/architecture.drawio.png)

## アーキテクチャ

```
GlobalDnsStack (ap-northeast-1)       # Route53 HostedZone
    ↓
TokyoCertificateStack (ap-northeast-1)  # ACM証明書（ALB用）
    ↓
DeployRoleStack (ap-northeast-1) # GitHub Actions用IAMロール
    ↓
MainStack (ap-northeast-1)       # VPC, ECS, ALB, AgentCore
```

## 初回デプロイ

### 1. ホストゾーンの作成

```bash
export CDK_DEFAULT_ACCOUNT=$(aws sts get-caller-identity --query "Account" --output text)
cd iac
npx cdk deploy \
  -c stageName=dev \
  d-acp-global-dns \
  --require-approval never
```

**手動作業**: AWSコンソールのRoute53からホストゾーンのNSレコードを確認し、ドメインレジストラのNSレコードを変更

### 2. 証明書の作成（ap-northeast-1）

ALB用の証明書を作成します。

```bash
npx cdk deploy \
  -c stageName=dev \
  d-acp-cert \
  --require-approval never
```

**手動作業**: DNS検証が完了するまで待機（NSレコードの伝播に数分〜数時間かかる場合があります）

### 3. GitHub Actions用デプロイロールの作成

```bash
npx cdk deploy \
  -c stageName=dev \
  d-acp-deploy-role \
  --require-approval never
```

### 4. メインスタックのデプロイ

```bash
npx cdk deploy \
  -c stageName=dev \
  d-acp-main \
  --require-approval never
```

### 5. ECRへのイメージプッシュ

```bash
cd apps/ui
export IMAGE_TAG=$(git rev-parse --short HEAD)
docker build -t ui:${IMAGE_TAG} .
```

```bash
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query "Account" --output text)
export ECR_REPOSITORY_URI=$(aws ssm get-parameter \
  --name "/dev/agent-core-playground/ecs/ecr-repository-uri" \
  --query "Parameter.Value" \
  --output text)

aws ecr get-login-password --region ap-northeast-1 | \
  docker login --username AWS --password-stdin ${AWS_ACCOUNT_ID}.dkr.ecr.ap-northeast-1.amazonaws.com

docker tag ui:${IMAGE_TAG} ${ECR_REPOSITORY_URI}:${IMAGE_TAG}
docker tag ui:${IMAGE_TAG} ${ECR_REPOSITORY_URI}:latest

docker push ${ECR_REPOSITORY_URI}:${IMAGE_TAG}
docker push ${ECR_REPOSITORY_URI}:latest
```

### 6. ECSサービスのデプロイ（ecspresso）

```bash
cd iac/ecspresso/ui
STAGE_NAME=dev IMAGE_TAG=latest ecspresso deploy
```

## ローカル開発

### Streamlit UIの起動

```bash
※ 現状はAWS上のAgentCoreと接続されるため、AWS資格情報を設定してください
pnpm dev
```

`.env` or `.envrc`に以下を設定
```
export SSM_PARAM_AGENT_RUNTIME_ARN=/dev/agent-core-playground/agent-core/runtime-arn
```

## 備考

### スタック命名規則
- `{stageName.short}-{projectName.short}-{stackType}`
  - stageName.short: `d`（dev）または `p`（prd）
  - projectName.short: `acp`（agent-core-playground）

### SSMパラメータ
- パス形式: `/{stageName}/{projectName}/xxx`
- 例: `/dev/agent-core-playground/ecs/cluster-name`

### デプロイ順序の依存関係
1. `GlobalDnsStack` → NSレコード設定（手動）
2. `TokyoCertificateStack` → DNS検証完了待ち
3. `DeployRoleStack`（独立）
4. `MainStack` → GlobalDnsStack, TokyoCertificateStackに依存
