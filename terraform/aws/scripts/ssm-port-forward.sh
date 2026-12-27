#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AWS_DIR="$(dirname "$SCRIPT_DIR")"

LOCAL_PORT=${1:-6379}
REMOTE_PORT=${2:-6379}
REGION=${3:-$(cd "$AWS_DIR" && terraform output -raw aws_region 2>/dev/null || echo "us-east-1")}
PRIVATE_IP=$(cd "$AWS_DIR" && terraform output -raw cache_instance_private_ip 2>/dev/null)

if [ -z "$PRIVATE_IP" ]; then
    echo "エラー: EC2 プライベート IP を取得できませんでした"
    exit 1
fi

INSTANCE_ID=$(aws ec2 describe-instances \
    --filters "Name=private-ip-address,Values=$PRIVATE_IP" \
    --query "Reservations[0].Instances[0].InstanceId" \
    --output text \
    --region "$REGION")

if [ -z "$INSTANCE_ID" ] || [ "$INSTANCE_ID" = "None" ]; then
    echo "エラー: インスタンス ID を取得できませんでした (IP: $PRIVATE_IP)"
    exit 1
fi

echo "ポートフォワードを開始します (Instance: $INSTANCE_ID, Region: $REGION)"
echo "  localhost:$LOCAL_PORT -> EC2:$REMOTE_PORT"
aws ssm start-session \
    --target "$INSTANCE_ID" \
    --document-name AWS-StartPortForwardingSession \
    --parameters "{\"portNumber\":[\"$REMOTE_PORT\"],\"localPortNumber\":[\"$LOCAL_PORT\"]}" \
    --region "$REGION"
