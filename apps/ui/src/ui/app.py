"""
Streamlit UI for AgentCore Runtime

AgentCore Runtimeにデプロイされたエージェントと対話するUI。
"""

import json
import os
import uuid

import boto3
import streamlit as st

AWS_REGION = os.environ.get("AWS_REGION", "ap-northeast-1")


def get_runtime_arn_from_ssm(region: str) -> str | None:
    """SSMパラメータストアからARNを取得"""
    param_name = os.environ.get("SSM_PARAM_AGENT_RUNTIME_ARN")
    if not param_name:
        return None
    try:
        ssm = boto3.client("ssm", region_name=region)
        response = ssm.get_parameter(Name=param_name)
        return response["Parameter"]["Value"]
    except Exception:
        return None


def get_agent_runtime_arn(region: str) -> str:
    """環境変数 → SSM → 空文字の優先順位でARNを取得"""
    # 1. 環境変数から取得
    env_arn = os.environ.get("AGENT_RUNTIME_ARN", "")
    if env_arn:
        return env_arn

    # 2. SSMパラメータストアから取得
    ssm_arn = get_runtime_arn_from_ssm(region)
    if ssm_arn:
        return ssm_arn

    return ""


def invoke_agent(client, session_id: str, prompt: str, agent_arn: str) -> str:
    """AgentCore Runtimeのエージェントを呼び出す"""
    try:
        response = client.invoke_agent_runtime(
            agentRuntimeArn=agent_arn,
            runtimeSessionId=session_id,
            payload=json.dumps({"prompt": prompt}).encode(),
        )

        # レスポンスを読み取り
        body = response["response"].read().decode("utf-8")
        result = json.loads(body)

        # テキストを抽出
        if "result" in result:
            inner = result["result"]
            if isinstance(inner, dict) and "content" in inner:
                contents = inner["content"]
                if isinstance(contents, list):
                    texts = [c.get("text", "") for c in contents if "text" in c]
                    return "\n".join(texts)
            return str(inner)
        return str(result)

    except Exception as e:
        return f"Error: {e}"


def main():
    st.set_page_config(
        page_title="AgentCore Chat",
        page_icon="🤖",
        layout="centered",
    )

    st.title("🤖 AgentCore Chat")
    st.caption("AWS Bedrock AgentCore Runtimeと対話するUI")

    # サイドバーで設定
    with st.sidebar:
        st.header("設定")

        region = st.selectbox(
            "AWS Region",
            options=["ap-northeast-1", "us-east-1", "us-west-2"],
            index=0,
        )

        # ARNを取得（環境変数 → SSM → 手動入力）
        default_arn = get_agent_runtime_arn(region)
        agent_arn = st.text_input(
            "Agent Runtime ARN",
            value=default_arn,
            help="AgentCore RuntimeのARNを入力してください（SSMから自動取得可能）",
        )

        if st.button("チャット履歴をクリア"):
            st.session_state.messages = []
            st.session_state.session_id = None
            st.rerun()

    # セッションID管理
    if "session_id" not in st.session_state or st.session_state.session_id is None:
        st.session_state.session_id = str(uuid.uuid4())

    # メッセージ履歴の初期化
    if "messages" not in st.session_state:
        st.session_state.messages = []

    # メッセージ履歴の表示
    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            st.markdown(message["content"])

    # ユーザー入力
    if prompt := st.chat_input("メッセージを入力してください..."):
        if not agent_arn:
            st.error("Agent Runtime ARNを設定してください")
            return

        # ユーザーメッセージを追加
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)

        # エージェントを呼び出し
        with st.chat_message("assistant"):
            with st.spinner("考え中..."):
                client = boto3.client("bedrock-agentcore", region_name=region)
                response = invoke_agent(
                    client,
                    st.session_state.session_id,
                    prompt,
                    agent_arn,
                )
            st.markdown(response)

        # アシスタントメッセージを追加
        st.session_state.messages.append({"role": "assistant", "content": response})


if __name__ == "__main__":
    main()
