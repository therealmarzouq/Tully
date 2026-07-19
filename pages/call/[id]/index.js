import React, { useRef, useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { ChevronLeft, MicOff, Video } from "react-feather";
import firebase from "firebase/app";
import "firebase/firestore";
import initFirebase from "../../../services/firebase";
import {
  useAuthUser,
  withAuthUser,
  withAuthUserTokenSSR,
  AuthAction,
} from "next-firebase-auth";

initFirebase();

const servers = {
  iceServers: [
    {
      urls: [
        "stun:stun1.l.google.com:19302",
        "stun:stun2.l.google.com:19302",
      ],
    },
  ],
  iceCandidatePoolSize: 10,
};

const Call = () => {
  const AuthUser = useAuthUser();
  const firestore = firebase.firestore();
  const connection = useRef(null);
  const localStream = useRef(null);
  const remoteStream = useRef(null);
  const webcamVideo = useRef(null);
  const remoteVideo = useRef(null);
  const [callData, setCallData] = useState(null);
  const [videoOn, setVideoOn] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const router = useRouter();
  const { id } = router.query;

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const setup = async () => {
      await faceapi.nets.ssdMobilenetv1.load("/weights");
      await faceapi.loadFaceExpressionModel("/weights");
      connection.current = new RTCPeerConnection(servers);
      await startMedia();
      if (cancelled) return;

      const callDoc = await firestore.collection("calls").doc(id).get();
      const data = callDoc.data();
      if (cancelled || !data) return;
      setCallData(data);

      if (AuthUser.email === data.data.host && router.query.v1 == 1) {
        await callButton();
        router.push(
          { pathname: `/call/[id]`, query: { id } },
          `/call/${id}`,
          { shallow: true }
        );
      } else if (data.offer) {
        await answerButton();
      }
    };
    setup();

    return () => {
      cancelled = true;
      localStream.current?.getTracks().forEach((track) => track.stop());
      connection.current?.close();
    };
  }, [id]);

  const startMedia = async () => {
    localStream.current = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    remoteStream.current = new MediaStream();

    localStream.current.getTracks().forEach((track) => {
      connection.current.addTrack(track, localStream.current);
    });

    connection.current.ontrack = (event) => {
      event.streams[0].getTracks().forEach((track) => {
        remoteStream.current.addTrack(track);
      });
    };

    webcamVideo.current.srcObject = localStream.current;
    remoteVideo.current.srcObject = remoteStream.current;
    webcamVideo.current.muted = true;
  };

  const toggleVideo = () => {
    const track = localStream.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setVideoOn(track.enabled);
  };

  const toggleAudio = () => {
    const track = localStream.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setAudioOn(track.enabled);
  };

  const endCall = () => {
    localStream.current?.getTracks().forEach((track) => track.stop());
    connection.current?.close();
    router.push("/dashboard");
  };

  const callButton = async () => {
    const callDoc = firestore.collection("calls").doc(id);
    const offerCandidates = callDoc.collection("offerCandidates");
    const answerCandidates = callDoc.collection("answerCandidates");

    connection.current.onicecandidate = (event) => {
      event.candidate && offerCandidates.add(event.candidate.toJSON());
    };

    const offerDescription = await connection.current.createOffer();
    await connection.current.setLocalDescription(offerDescription);

    const offer = {
      sdp: offerDescription.sdp,
      type: offerDescription.type,
    };
    await callDoc.update({ offer });

    callDoc.onSnapshot((snapshot) => {
      const data = snapshot.data();
      if (!connection.current.currentRemoteDescription && data?.answer) {
        const answerDescription = new RTCSessionDescription(data.answer);
        connection.current.setRemoteDescription(answerDescription);
      }
    });

    answerCandidates.onSnapshot((snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          const candidate = new RTCIceCandidate(change.doc.data());
          connection.current.addIceCandidate(candidate);
        }
      });
    });
  };

  const answerButton = async () => {
    const callDoc = firestore.collection("calls").doc(id);
    const answerCandidates = callDoc.collection("answerCandidates");
    const offerCandidates = callDoc.collection("offerCandidates");

    connection.current.onicecandidate = (event) => {
      event.candidate && answerCandidates.add(event.candidate.toJSON());
    };

    const callDataSnapshot = (await callDoc.get()).data();

    await connection.current.setRemoteDescription(
      new RTCSessionDescription(callDataSnapshot.offer)
    );

    const answerDescription = await connection.current.createAnswer();
    await connection.current.setLocalDescription(answerDescription);

    const answer = {
      type: answerDescription.type,
      sdp: answerDescription.sdp,
    };

    await callDoc.update({ answer });

    offerCandidates.onSnapshot((snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          connection.current.addIceCandidate(
            new RTCIceCandidate(change.doc.data())
          );
        }
      });
    });
  };

  const onPlay = async () => {
    const videoEl = webcamVideo.current;
    if (!videoEl) return;

    if (videoEl.paused || videoEl.ended || !isFaceDetectionModelLoaded())
      return setTimeout(() => onPlay(), 100);

    const minConfidence = 0.5;
    const options = new faceapi.SsdMobilenetv1Options({ minConfidence });

    const result = await faceapi
      .detectSingleFace(videoEl, options)
      .withFaceExpressions();

    if (result) {
      const canvas = document.getElementById("overlay");
      if (canvas) {
        const dims = faceapi.matchDimensions(canvas, videoEl, true);
        const resizedResult = faceapi.resizeResults(result, dims);
        faceapi.draw.drawDetections(canvas, resizedResult);
        faceapi.draw.drawFaceExpressions(canvas, resizedResult, minConfidence);
      }
    }

    setTimeout(() => onPlay(), 100);
  };

  const isFaceDetectionModelLoaded = () =>
    !!faceapi.nets.ssdMobilenetv1.params;

  return (
    <>
      <Head>
        <title>
          {callData?.data?.title
            ? `${callData.data.title} | Emotion-Aware Video Chat`
            : "Call | Emotion-Aware Video Chat"}
        </title>
      </Head>
      <div className="h-screen md:grid grid-cols-3 grid-flow-col gap-8 px-12">
        <section className="col-span-3 my-4">
          <header>
            <div className="flex justify-between py-5 w-full border-b border-solid border-gray-200">
              <div className="flex">
                <button
                  onClick={endCall}
                  className="bg-gray-200 px-1 py-2 inline-block rounded-xl items-center">
                  <ChevronLeft className="h-4 stroke-current text-gray-500" />
                </button>
                <h1 className="text-gray-900 font-semibold px-4 text-lg">
                  {callData?.data?.title || "Call"}
                </h1>
              </div>
            </div>
          </header>
          <main>
            <div className="rounded-xl relative flex flex-col justify-between">
              <div
                className="w-full h-5/6 bg-gray-200 p-4 rounded-xl grid grid-cols-2 gap-4"
                style={{ minHeight: "calc( 100vh - 11rem)" }}>
                <div className="flex items-center col-start-1 col-end-2 relative">
                  <video
                    className="rounded-xl object-cover w-full h-full"
                    style={{ transform: "rotateY(180deg)" }}
                    onLoadedMetadata={onPlay}
                    ref={webcamVideo}
                    autoPlay
                    playsInline></video>
                  <p className="absolute bottom-3 left-3 text-sm text-white">
                    {AuthUser.email ? AuthUser.email.split("@")[0] : ""}
                    &nbsp;| &nbsp;
                    {new Intl.DateTimeFormat("en-GB", {
                      year: "numeric",
                      month: "long",
                      day: "2-digit",
                    }).format(Date.now())}
                  </p>

                  <canvas className="absolute h-full w-full" id="overlay" />
                </div>
                <div className="flex items-center">
                  <video
                    className="rounded-xl object-cover w-full h-full"
                    ref={remoteVideo}
                    autoPlay
                    playsInline></video>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-center mt-5">
                  <button
                    onClick={toggleAudio}
                    className={`${
                      audioOn ? "bg-gray-400" : "bg-red-400"
                    } inline-block px-4 py-4 rounded-full mx-2`}>
                    <MicOff className="fill-current text-white h-4 w-4" />
                  </button>
                  <button
                    onClick={endCall}
                    className="bg-red-400 inline-block px-4 py-3 rounded-xl mx-2 text-white font-medium">
                    End Call
                  </button>
                  <button
                    onClick={toggleVideo}
                    className={`${
                      videoOn ? "bg-gray-400" : "bg-red-400"
                    } inline-block px-4 py-4 rounded-full mx-2`}>
                    <Video className="fill-current text-white h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </main>
        </section>
      </div>
    </>
  );
};

export const getServerSideProps = withAuthUserTokenSSR({
  whenUnauthed: AuthAction.REDIRECT_TO_LOGIN,
  authPageURL: "/",
})();

export default withAuthUser({
  whenUnauthedAfterInit: AuthAction.REDIRECT_TO_LOGIN,
  authPageURL: "/",
})(Call);
